import axios, { type AxiosInstance } from 'axios';
import type {
  IDocumentSnapshot,
  IDocumentUpdateEntry,
  INodeRecord,
  IPresenceState,
  ISpacePlugin,
  ISyncCursor,
  IWorkspaceInvite,
  IWorkspaceMember,
  IWorkspaceSnapshot,
  IWorkspaceSummary,
  IYjsAwarenessFrame,
  SpaceMutationType,
} from '@vork-stack/space-core';

interface IApiEnvelope<T> {
  data?: T;
}

export interface ISyncPullResponse {
  cursor: ISyncCursor;
  hasMore: boolean;
  nodes: INodeRecord[];
  nodeUpdates: Array<{
    revision: number;
    nodeId: string;
    action: string;
    payload: Record<string, unknown>;
    actorId: number;
    createdAt: string;
  }>;
  documentUpdates: IDocumentUpdateEntry[];
}

export interface IPushMutationsResponse {
  results: Array<{
    mutationId: string;
    status: 'applied' | 'duplicate';
    revision: number;
  }>;
  cursor: ISyncCursor;
}

export interface IRealtimeEventHandlers {
  onConnected?: (payload: {
    workspaceId: string;
    presence: IPresenceState[];
    yjsFrames?: IYjsAwarenessFrame[];
  }) => void;
  onSync?: (payload: {
    nodeCursor: number;
    documentCursor: number;
    actorId: number;
    documentIds?: string[];
  }) => void;
  onAwareness?: (payload: { workspaceId: string; presence: IPresenceState[] }) => void;
  onYjsAwareness?: (frame: IYjsAwarenessFrame) => void;
  onMembersChanged?: (payload: { workspaceId: string; timestamp: number }) => void;
  onShutdown?: () => void;
  onError?: () => void;
}

function unwrap<T>(payload: IApiEnvelope<T> | T): T {
  if (payload && typeof payload === 'object' && 'data' in payload && payload.data !== undefined) {
    return payload.data;
  }
  return payload as T;
}

export class VorkSpaceTransport {
  private readonly http: AxiosInstance;
  private readonly baseUrl: string;
  private getToken: () => string | null;

  constructor(options: { baseUrl?: string; getToken: () => string | null }) {
    this.baseUrl = (options.baseUrl ?? '/api/v1').replace(/\/$/, '');
    this.getToken = options.getToken;
    this.http = axios.create({
      baseURL: this.baseUrl,
      timeout: 15_000,
    });
    this.http.interceptors.request.use((config) => {
      const token = this.getToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });
  }

  async listWorkspaces(): Promise<IWorkspaceSummary[]> {
    const res = await this.http.get<IApiEnvelope<IWorkspaceSummary[]>>('/space/workspaces');
    return unwrap(res.data);
  }

  async createWorkspace(input: {
    name: string;
    slug?: string;
    description?: string;
  }): Promise<IWorkspaceSummary> {
    const res = await this.http.post<IApiEnvelope<IWorkspaceSummary>>('/space/workspaces', input);
    return unwrap(res.data);
  }

  async getSnapshot(workspaceId: string): Promise<IWorkspaceSnapshot> {
    const res = await this.http.get<IApiEnvelope<IWorkspaceSnapshot>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/snapshot`,
    );
    return unwrap(res.data);
  }

  async listMembers(workspaceId: string): Promise<IWorkspaceMember[]> {
    const res = await this.http.get<IApiEnvelope<IWorkspaceMember[]>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/members`,
    );
    return unwrap(res.data);
  }

  async addMember(
    workspaceId: string,
    input: { identifier: string; role?: 'editor' | 'viewer' },
  ): Promise<IWorkspaceMember[]> {
    const res = await this.http.post<IApiEnvelope<IWorkspaceMember[]>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/members`,
      input,
    );
    return unwrap(res.data);
  }

  async updateMemberRole(
    workspaceId: string,
    userId: number,
    role: 'editor' | 'viewer',
  ): Promise<IWorkspaceMember[]> {
    const res = await this.http.patch<IApiEnvelope<IWorkspaceMember[]>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(String(userId))}`,
      { role },
    );
    return unwrap(res.data);
  }

  async removeMember(workspaceId: string, userId: number): Promise<void> {
    await this.http.delete(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(String(userId))}`,
    );
  }

  async listInvites(workspaceId: string): Promise<IWorkspaceInvite[]> {
    const res = await this.http.get<IApiEnvelope<IWorkspaceInvite[]>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/invites`,
    );
    return unwrap(res.data);
  }

  async createInvite(
    workspaceId: string,
    input?: { role?: 'editor' | 'viewer'; maxUses?: number; expiresInHours?: number },
  ): Promise<IWorkspaceInvite> {
    const res = await this.http.post<IApiEnvelope<IWorkspaceInvite>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/invites`,
      input ?? {},
    );
    return unwrap(res.data);
  }

  async revokeInvite(workspaceId: string, code: string): Promise<void> {
    await this.http.delete(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/invites/${encodeURIComponent(code)}`,
    );
  }

  async joinByInvite(code: string): Promise<IWorkspaceSummary> {
    const res = await this.http.post<IApiEnvelope<IWorkspaceSummary>>(
      `/space/invites/${encodeURIComponent(code.trim())}/join`,
    );
    return unwrap(res.data);
  }

  async listPlugins(workspaceId: string): Promise<ISpacePlugin[]> {
    const res = await this.http.get<IApiEnvelope<ISpacePlugin[]>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/plugins`,
    );
    return unwrap(res.data);
  }

  async createPlugin(
    workspaceId: string,
    input: {
      name: string;
      description?: string;
      icon?: string;
      htmlContent: string;
      defaultHeight?: number;
    },
  ): Promise<ISpacePlugin> {
    const res = await this.http.post<IApiEnvelope<ISpacePlugin>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/plugins`,
      input,
    );
    return unwrap(res.data);
  }

  async updatePlugin(
    workspaceId: string,
    pluginId: string,
    input: {
      name?: string;
      description?: string;
      icon?: string;
      htmlContent?: string;
      defaultHeight?: number;
    },
  ): Promise<ISpacePlugin> {
    const res = await this.http.patch<IApiEnvelope<ISpacePlugin>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/plugins/${encodeURIComponent(pluginId)}`,
      input,
    );
    return unwrap(res.data);
  }

  async deletePlugin(workspaceId: string, pluginId: string): Promise<void> {
    await this.http.delete(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/plugins/${encodeURIComponent(pluginId)}`,
    );
  }

  async getDocument(workspaceId: string, documentId: string): Promise<IDocumentSnapshot> {
    const res = await this.http.get<IApiEnvelope<IDocumentSnapshot>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/documents/${encodeURIComponent(documentId)}`,
    );
    return unwrap(res.data);
  }

  async syncPull(
    workspaceId: string,
    cursor: ISyncCursor,
    limit = 200,
  ): Promise<ISyncPullResponse> {
    const res = await this.http.post<IApiEnvelope<ISyncPullResponse>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/sync`,
      {
        nodeCursor: cursor.nodeCursor,
        documentCursor: cursor.documentCursor,
        limit,
      },
    );
    return unwrap(res.data);
  }

  async pushMutations(
    workspaceId: string,
    mutations: readonly SpaceMutationType[],
  ): Promise<IPushMutationsResponse> {
    const res = await this.http.post<IApiEnvelope<IPushMutationsResponse>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/mutations`,
      { mutations },
    );
    return unwrap(res.data);
  }

  async updateAwareness(
    workspaceId: string,
    payload: {
      clientId: string;
      activeNodeId?: string | null;
      documentId?: string | null;
      yjsAwarenessBase64?: string;
      cursor?: { anchor: number; head: number } | null;
      status?: 'online' | 'away' | 'offline';
    },
  ): Promise<IPresenceState[]> {
    const res = await this.http.post<IApiEnvelope<{ presence: IPresenceState[] }>>(
      `/space/workspaces/${encodeURIComponent(workspaceId)}/awareness`,
      payload,
    );
    return unwrap(res.data).presence;
  }

  openEventStream(workspaceId: string, handlers: IRealtimeEventHandlers): () => void {
    if (typeof EventSource === 'undefined') {
      return () => undefined;
    }
    const token = this.getToken();
    const query = token ? `?token=${encodeURIComponent(token)}` : '';
    const url = `${this.baseUrl}/space/workspaces/${encodeURIComponent(workspaceId)}/events${query}`;
    const source = new EventSource(url);

    source.addEventListener('connected', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent<string>).data) as {
          workspaceId: string;
          presence: IPresenceState[];
          yjsFrames?: IYjsAwarenessFrame[];
        };
        handlers.onConnected?.(data);
      } catch {
        // ignore malformed event
      }
    });

    source.addEventListener('sync', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent<string>).data) as {
          nodeCursor: number;
          documentCursor: number;
          actorId: number;
          documentIds?: string[];
        };
        handlers.onSync?.(data);
      } catch {
        // ignore malformed event
      }
    });

    source.addEventListener('awareness', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent<string>).data) as {
          workspaceId: string;
          presence: IPresenceState[];
        };
        handlers.onAwareness?.(data);
      } catch {
        // ignore malformed event
      }
    });

    source.addEventListener('yjs-awareness', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent<string>).data) as IYjsAwarenessFrame;
        handlers.onYjsAwareness?.(data);
      } catch {
        // ignore malformed event
      }
    });

    source.addEventListener('members', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent<string>).data) as {
          workspaceId: string;
          timestamp: number;
        };
        handlers.onMembersChanged?.(data);
      } catch {
        // ignore malformed event
      }
    });

    source.addEventListener('shutdown', () => {
      source.close();
      handlers.onShutdown?.();
    });

    source.onerror = () => {
      handlers.onError?.();
    };

    return () => {
      source.close();
    };
  }
}
