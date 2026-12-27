import {
  generateSpaceId,
  type INodeRecord,
  type IPresenceState,
  type ISyncCursor,
  type IWorkspaceMember,
  type IYjsAwarenessFrame,
  type NodeKindType,
  type SpaceMutationType,
} from '@vork-stack/space-core';
import { SpaceLocalStore } from './local-store';
import { VorkSpaceTransport } from './vork-transport';

export type SyncConnectionStateType = 'idle' | 'syncing' | 'connected' | 'offline' | 'reconnecting';

export interface ISyncEngineStatus {
  connection: SyncConnectionStateType;
  pendingMutations: number;
  cursor: ISyncCursor;
  lastSyncedAt: number | null;
}

type ChangeListenerType = () => void;
type DocumentUpdateListenerType = (documentId: string, updatesBase64: string[]) => void;
type PresenceListenerType = (presence: IPresenceState[]) => void;
type YjsAwarenessListenerType = (frame: IYjsAwarenessFrame) => void;

const MAX_MUTATION_RETRIES = 10;

export class SpaceSyncEngine {
  readonly store: SpaceLocalStore;
  readonly transport: VorkSpaceTransport;
  readonly clientId: string;

  private workspaceId: string | null = null;
  private members: IWorkspaceMember[] = [];
  private presence: IPresenceState[] = [];
  private readonly yjsFramesByDoc = new Map<string, Map<string, IYjsAwarenessFrame>>();
  private status: ISyncEngineStatus = {
    connection: 'idle',
    pendingMutations: 0,
    cursor: { nodeCursor: 0, documentCursor: 0 },
    lastSyncedAt: null,
  };

  private stopEvents: (() => void) | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private isFlushing = false;
  private isPulling = false;
  private retryDelayMs = 1200;

  private readonly changeListeners = new Set<ChangeListenerType>();
  private readonly docUpdateListeners = new Set<DocumentUpdateListenerType>();
  private readonly presenceListeners = new Set<PresenceListenerType>();
  private readonly yjsAwarenessListeners = new Set<YjsAwarenessListenerType>();

  constructor(options: { transport: VorkSpaceTransport; store?: SpaceLocalStore }) {
    this.transport = options.transport;
    this.store = options.store ?? new SpaceLocalStore();
    this.clientId = generateSpaceId('cli');
  }

  getStatus(): ISyncEngineStatus {
    return { ...this.status, cursor: { ...this.status.cursor } };
  }

  getMembers(): IWorkspaceMember[] {
    return [...this.members];
  }

  getPresence(): IPresenceState[] {
    return [...this.presence];
  }

  getCachedYjsFrames(documentId: string): IYjsAwarenessFrame[] {
    const map = this.yjsFramesByDoc.get(documentId);
    if (!map) return [];
    return Array.from(map.values()).filter((frame) => frame.clientId !== this.clientId);
  }

  subscribe(listener: ChangeListenerType): () => void {
    this.changeListeners.add(listener);
    return () => {
      this.changeListeners.delete(listener);
    };
  }

  onRemoteDocumentUpdates(listener: DocumentUpdateListenerType): () => void {
    this.docUpdateListeners.add(listener);
    return () => {
      this.docUpdateListeners.delete(listener);
    };
  }

  onPresenceChange(listener: PresenceListenerType): () => void {
    this.presenceListeners.add(listener);
    return () => {
      this.presenceListeners.delete(listener);
    };
  }

  onRemoteYjsAwareness(listener: YjsAwarenessListenerType): () => void {
    this.yjsAwarenessListeners.add(listener);
    return () => {
      this.yjsAwarenessListeners.delete(listener);
    };
  }

  private emitChange(): void {
    for (const listener of this.changeListeners) {
      listener();
    }
  }

  private emitPresence(next: IPresenceState[]): void {
    this.presence = next;
    for (const listener of this.presenceListeners) {
      listener(next);
    }
    this.emitChange();
  }

  private ingestYjsFrame(frame: IYjsAwarenessFrame): void {
    if (frame.clientId === this.clientId) return;
    let docMap = this.yjsFramesByDoc.get(frame.documentId);
    if (!docMap) {
      docMap = new Map();
      this.yjsFramesByDoc.set(frame.documentId, docMap);
    }
    docMap.set(frame.clientId, frame);
    for (const listener of this.yjsAwarenessListeners) {
      listener(frame);
    }
  }

  async connectWorkspace(workspaceId: string, onlineMode = true): Promise<void> {
    this.disconnect();
    this.workspaceId = workspaceId;
    this.yjsFramesByDoc.clear();

    const savedCursor = await this.store.getCursor(workspaceId);
    const pending = await this.store.listMutations(workspaceId);
    this.status = {
      connection: onlineMode ? 'syncing' : 'offline',
      pendingMutations: pending.length,
      cursor: savedCursor,
      lastSyncedAt: null,
    };
    this.emitChange();

    if (!onlineMode) {
      return;
    }

    try {
      const snapshot = await this.transport.getSnapshot(workspaceId);
      this.members = snapshot.members;
      await this.store.upsertNodes(snapshot.nodes);
      await this.store.setCursor(workspaceId, snapshot.cursor);
      this.status = {
        ...this.status,
        connection: 'connected',
        cursor: snapshot.cursor,
        lastSyncedAt: Date.now(),
      };
      this.emitPresence(snapshot.presence);
      this.startRealtimeStream(workspaceId);
      if (pending.length > 0) {
        void this.flushMutations();
      }
    } catch {
      this.status = { ...this.status, connection: 'offline' };
      this.emitChange();
      this.scheduleReconnect();
    }
  }

  disconnect(): void {
    if (this.stopEvents) {
      this.stopEvents();
      this.stopEvents = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
  }

  async refreshMembers(): Promise<IWorkspaceMember[]> {
    if (!this.workspaceId || this.status.connection === 'offline') {
      return [...this.members];
    }
    try {
      const list = await this.transport.listMembers(this.workspaceId);
      this.members = list;
      this.emitChange();
      return list;
    } catch {
      return [...this.members];
    }
  }

  setMembers(list: IWorkspaceMember[]): void {
    this.members = [...list];
    this.emitChange();
  }

  async getNodes(): Promise<INodeRecord[]> {
    if (!this.workspaceId) return [];
    const list = await this.store.getNodes(this.workspaceId);
    return list.sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
  }

  async loadDocumentUpdates(documentId: string): Promise<string[]> {
    const local = await this.store.getDocumentUpdates(documentId);
    if (!this.workspaceId || this.status.connection === 'offline') {
      return local;
    }
    try {
      const remote = await this.transport.getDocument(this.workspaceId, documentId);
      if (remote.yjsFrames && remote.yjsFrames.length > 0) {
        for (const frame of remote.yjsFrames) {
          this.ingestYjsFrame(frame);
        }
      }
      const remoteUpdates = remote.updates.map((u) => u.updateBase64);
      if (remoteUpdates.length > 0) {
        const merged =
          local.length > remoteUpdates.length ? [...remoteUpdates, ...local] : remoteUpdates;
        await this.store.replaceDocumentUpdates(this.workspaceId, documentId, merged);
        return merged;
      }
      return local;
    } catch {
      return local;
    }
  }

  async createNode(input: {
    parentId: string | null;
    rootId?: string;
    type: NodeKindType;
    title: string;
    icon?: string | null;
    attributes?: Record<string, unknown>;
    sortOrder?: number;
    actorId: number;
  }): Promise<INodeRecord> {
    if (!this.workspaceId) {
      throw new Error('尚未连接工作区');
    }
    const id = generateSpaceId(input.type.slice(0, 2));
    const now = new Date().toISOString();
    const record: INodeRecord = {
      id,
      workspaceId: this.workspaceId,
      parentId: input.parentId,
      rootId: input.rootId ?? input.parentId ?? id,
      type: input.type,
      title: input.title,
      icon: input.icon ?? null,
      attributes: input.attributes ?? {},
      sortOrder: input.sortOrder ?? 0,
      revision: 0,
      createdBy: input.actorId,
      updatedBy: input.actorId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    await this.store.upsertNodes([record]);
    await this.enqueue({
      mutationId: generateSpaceId('mut'),
      kind: 'node.create',
      payload: {
        id: record.id,
        parentId: record.parentId,
        rootId: record.rootId,
        type: record.type,
        title: record.title,
        icon: record.icon,
        attributes: record.attributes,
        sortOrder: record.sortOrder,
      },
    });
    return record;
  }

  async updateNode(input: {
    id: string;
    title?: string;
    icon?: string | null;
    attributes?: Record<string, unknown>;
    sortOrder?: number;
    actorId: number;
  }): Promise<void> {
    if (!this.workspaceId) return;
    const nodes = await this.store.getNodes(this.workspaceId);
    const existing = nodes.find((n) => n.id === input.id);
    if (!existing) return;

    const updated: INodeRecord = {
      ...existing,
      title: input.title ?? existing.title,
      icon: input.icon !== undefined ? input.icon : existing.icon,
      attributes: input.attributes
        ? { ...existing.attributes, ...input.attributes }
        : existing.attributes,
      sortOrder: input.sortOrder ?? existing.sortOrder,
      updatedBy: input.actorId,
      updatedAt: new Date().toISOString(),
    };
    await this.store.upsertNodes([updated]);
    await this.enqueue({
      mutationId: generateSpaceId('mut'),
      kind: 'node.update',
      payload: {
        id: input.id,
        title: input.title,
        icon: input.icon,
        attributes: input.attributes,
        sortOrder: input.sortOrder,
      },
    });
  }

  async deleteNode(id: string, actorId: number): Promise<void> {
    if (!this.workspaceId) return;
    const nodes = await this.store.getNodes(this.workspaceId);
    const existing = nodes.find((n) => n.id === id);
    if (!existing) return;

    const now = new Date().toISOString();
    await this.store.upsertNodes([
      {
        ...existing,
        updatedBy: actorId,
        updatedAt: now,
        deletedAt: now,
      },
    ]);
    await this.enqueue({
      mutationId: generateSpaceId('mut'),
      kind: 'node.delete',
      payload: { id },
    });
  }

  async recordDocumentUpdate(
    documentId: string,
    updateBase64: string,
    contentJson?: Record<string, unknown>,
  ): Promise<void> {
    if (!this.workspaceId) return;
    await this.store.appendDocumentUpdates(this.workspaceId, documentId, [updateBase64]);
    await this.enqueue({
      mutationId: generateSpaceId('mut'),
      kind: 'document.update',
      payload: {
        documentId,
        updateBase64,
        contentJson,
      },
    });
  }

  async sendAwareness(
    activeNodeId: string | null,
    status: 'online' | 'away' | 'offline' = 'online',
  ): Promise<void> {
    if (!this.workspaceId || this.status.connection === 'offline') return;
    try {
      const next = await this.transport.updateAwareness(this.workspaceId, {
        clientId: this.clientId,
        activeNodeId,
        status,
      });
      this.emitPresence(next);
    } catch {
      // Awareness is ephemeral; ignore transient network failure
    }
  }

  async sendYjsAwareness(documentId: string, updateBase64: string): Promise<void> {
    if (!this.workspaceId || this.status.connection === 'offline' || !updateBase64) return;
    try {
      await this.transport.updateAwareness(this.workspaceId, {
        clientId: this.clientId,
        documentId,
        activeNodeId: documentId,
        yjsAwarenessBase64: updateBase64,
        status: 'online',
      });
    } catch {
      // Cursor awareness is ephemeral; ignore transient network failure
    }
  }

  private async enqueue(mutation: SpaceMutationType): Promise<void> {
    if (!this.workspaceId) return;
    await this.store.enqueueMutation({
      mutation,
      workspaceId: this.workspaceId,
      createdAt: Date.now(),
      retries: 0,
    });
    const pending = await this.store.listMutations(this.workspaceId);
    this.status = { ...this.status, pendingMutations: pending.length };
    this.emitChange();
    this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flushMutations();
    }, 180);
  }

  async flushMutations(): Promise<void> {
    if (this.isFlushing || !this.workspaceId) return;
    const workspaceId = this.workspaceId;
    const queued = await this.store.listMutations(workspaceId);
    if (queued.length === 0) return;

    this.isFlushing = true;
    this.status = { ...this.status, connection: 'syncing' };
    this.emitChange();

    try {
      const batch = queued.slice(0, 50);
      const response = await this.transport.pushMutations(
        workspaceId,
        batch.map((item) => item.mutation),
      );
      await this.store.removeMutations(response.results.map((r) => r.mutationId));
      const remaining = await this.store.listMutations(workspaceId);
      this.status = {
        ...this.status,
        connection: 'connected',
        pendingMutations: remaining.length,
        lastSyncedAt: Date.now(),
      };
      this.emitChange();
      if (remaining.length > 0) {
        this.scheduleFlush();
      }
    } catch {
      const exceeded = queued.filter((item) => item.retries + 1 >= MAX_MUTATION_RETRIES);
      if (exceeded.length > 0) {
        await this.store.removeMutations(exceeded.map((e) => e.mutation.mutationId));
      }
      for (const item of queued) {
        if (item.retries + 1 < MAX_MUTATION_RETRIES) {
          await this.store.enqueueMutation({ ...item, retries: item.retries + 1 });
        }
      }
      this.status = { ...this.status, connection: 'offline' };
      this.emitChange();
      this.scheduleReconnect();
    } finally {
      this.isFlushing = false;
    }
  }

  async pullIncremental(): Promise<void> {
    if (this.isPulling || !this.workspaceId) return;
    const workspaceId = this.workspaceId;
    this.isPulling = true;
    try {
      const currentCursor = await this.store.getCursor(workspaceId);
      const result = await this.transport.syncPull(workspaceId, currentCursor);
      if (result.nodes.length > 0) {
        await this.store.upsertNodes(result.nodes);
      }
      const updatesByDoc = new Map<string, string[]>();
      for (const entry of result.documentUpdates) {
        const list = updatesByDoc.get(entry.documentId) ?? [];
        list.push(entry.updateBase64);
        updatesByDoc.set(entry.documentId, list);
      }
      for (const [docId, list] of updatesByDoc.entries()) {
        await this.store.appendDocumentUpdates(workspaceId, docId, list);
        for (const listener of this.docUpdateListeners) {
          listener(docId, list);
        }
      }
      await this.store.setCursor(workspaceId, result.cursor);
      this.status = {
        ...this.status,
        connection: 'connected',
        cursor: result.cursor,
        lastSyncedAt: Date.now(),
      };
      this.emitChange();
    } catch {
      this.status = { ...this.status, connection: 'offline' };
      this.emitChange();
    } finally {
      this.isPulling = false;
    }
  }

  private startRealtimeStream(workspaceId: string): void {
    if (this.stopEvents) {
      this.stopEvents();
    }
    this.stopEvents = this.transport.openEventStream(workspaceId, {
      onConnected: (payload) => {
        this.retryDelayMs = 1200;
        this.status = { ...this.status, connection: 'connected' };
        this.emitPresence(payload.presence);
        if (payload.yjsFrames && payload.yjsFrames.length > 0) {
          for (const frame of payload.yjsFrames) {
            this.ingestYjsFrame(frame);
          }
        }
      },
      onSync: () => {
        void this.pullIncremental();
      },
      onAwareness: (payload) => {
        this.emitPresence(payload.presence);
      },
      onYjsAwareness: (frame) => {
        this.ingestYjsFrame(frame);
      },
      onMembersChanged: () => {
        void this.refreshMembers();
      },
      onShutdown: () => {
        this.status = { ...this.status, connection: 'reconnecting' };
        this.emitChange();
        this.retryDelayMs = 800;
        this.scheduleReconnect();
      },
      onError: () => {
        if (this.status.connection !== 'offline') {
          this.status = { ...this.status, connection: 'reconnecting' };
          this.emitChange();
        }
      },
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || !this.workspaceId) return;
    const wsId = this.workspaceId;
    const delay = this.retryDelayMs;
    this.retryDelayMs = Math.min(this.retryDelayMs * 1.8, 15_000);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connectWorkspace(wsId, true);
    }, delay);
  }
}
