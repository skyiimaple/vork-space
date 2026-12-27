import type {
  INodeRecord,
  IQueuedMutation,
  ISyncCursor,
} from '@vork-stack/space-core';

const DB_NAME = 'vork-space-local-v1';
const DB_VERSION = 1;

const STORE_NODES = 'nodes';
const STORE_DOC_UPDATES = 'doc_updates';
const STORE_MUTATIONS = 'mutations';
const STORE_CURSORS = 'cursors';

export interface ILocalDocRecord {
  documentId: string;
  workspaceId: string;
  updates: string[];
  updatedAt: number;
}

interface ICursorRecord {
  workspaceId: string;
  nodeCursor: number;
  documentCursor: number;
}

export class SpaceLocalStore {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private readonly memoryNodes = new Map<string, INodeRecord>();
  private readonly memoryDocs = new Map<string, ILocalDocRecord>();
  private readonly memoryMutations = new Map<string, IQueuedMutation>();
  private readonly memoryCursors = new Map<string, ISyncCursor>();

  private get hasIndexedDb(): boolean {
    return typeof indexedDB !== 'undefined';
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NODES)) {
          const store = db.createObjectStore(STORE_NODES, { keyPath: 'id' });
          store.createIndex('workspaceId', 'workspaceId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_DOC_UPDATES)) {
          db.createObjectStore(STORE_DOC_UPDATES, { keyPath: 'documentId' });
        }
        if (!db.objectStoreNames.contains(STORE_MUTATIONS)) {
          const store = db.createObjectStore(STORE_MUTATIONS, {
            keyPath: 'mutation.mutationId',
          });
          store.createIndex('workspaceId', 'workspaceId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_CURSORS)) {
          db.createObjectStore(STORE_CURSORS, { keyPath: 'workspaceId' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return this.dbPromise;
  }

  async getNodes(workspaceId: string): Promise<INodeRecord[]> {
    if (!this.hasIndexedDb) {
      return Array.from(this.memoryNodes.values()).filter(
        (n) => n.workspaceId === workspaceId && !n.deletedAt,
      );
    }
    const db = await this.openDb();
    return new Promise<INodeRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NODES, 'readonly');
      const idx = tx.objectStore(STORE_NODES).index('workspaceId');
      const req = idx.getAll(IDBKeyRange.only(workspaceId));
      req.onsuccess = () => {
        const list = (req.result as INodeRecord[]).filter((n) => !n.deletedAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async upsertNodes(nodes: readonly INodeRecord[]): Promise<void> {
    if (nodes.length === 0) return;
    if (!this.hasIndexedDb) {
      for (const node of nodes) {
        this.memoryNodes.set(node.id, node);
      }
      return;
    }
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NODES, 'readwrite');
      const store = tx.objectStore(STORE_NODES);
      for (const node of nodes) {
        store.put(node);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getDocumentUpdates(documentId: string): Promise<string[]> {
    if (!this.hasIndexedDb) {
      return [...(this.memoryDocs.get(documentId)?.updates ?? [])];
    }
    const db = await this.openDb();
    return new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction(STORE_DOC_UPDATES, 'readonly');
      const req = tx.objectStore(STORE_DOC_UPDATES).get(documentId);
      req.onsuccess = () => {
        const record = req.result as ILocalDocRecord | undefined;
        resolve(record ? [...record.updates] : []);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async appendDocumentUpdates(
    workspaceId: string,
    documentId: string,
    updates: readonly string[],
  ): Promise<void> {
    if (updates.length === 0) return;
    const existing = await this.getDocumentUpdates(documentId);
    const merged = [...existing, ...updates];
    const record: ILocalDocRecord = {
      documentId,
      workspaceId,
      updates: merged,
      updatedAt: Date.now(),
    };
    if (!this.hasIndexedDb) {
      this.memoryDocs.set(documentId, record);
      return;
    }
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DOC_UPDATES, 'readwrite');
      tx.objectStore(STORE_DOC_UPDATES).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async replaceDocumentUpdates(
    workspaceId: string,
    documentId: string,
    updates: readonly string[],
  ): Promise<void> {
    const record: ILocalDocRecord = {
      documentId,
      workspaceId,
      updates: [...updates],
      updatedAt: Date.now(),
    };
    if (!this.hasIndexedDb) {
      this.memoryDocs.set(documentId, record);
      return;
    }
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DOC_UPDATES, 'readwrite');
      tx.objectStore(STORE_DOC_UPDATES).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async enqueueMutation(entry: IQueuedMutation): Promise<void> {
    if (!this.hasIndexedDb) {
      this.memoryMutations.set(entry.mutation.mutationId, entry);
      return;
    }
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MUTATIONS, 'readwrite');
      tx.objectStore(STORE_MUTATIONS).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async listMutations(workspaceId: string): Promise<IQueuedMutation[]> {
    if (!this.hasIndexedDb) {
      return Array.from(this.memoryMutations.values())
        .filter((m) => m.workspaceId === workspaceId)
        .sort((a, b) => a.createdAt - b.createdAt);
    }
    const db = await this.openDb();
    return new Promise<IQueuedMutation[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MUTATIONS, 'readonly');
      const idx = tx.objectStore(STORE_MUTATIONS).index('workspaceId');
      const req = idx.getAll(IDBKeyRange.only(workspaceId));
      req.onsuccess = () => {
        const list = (req.result as IQueuedMutation[]).sort(
          (a, b) => a.createdAt - b.createdAt,
        );
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async removeMutations(mutationIds: readonly string[]): Promise<void> {
    if (mutationIds.length === 0) return;
    if (!this.hasIndexedDb) {
      for (const id of mutationIds) {
        this.memoryMutations.delete(id);
      }
      return;
    }
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MUTATIONS, 'readwrite');
      const store = tx.objectStore(STORE_MUTATIONS);
      for (const id of mutationIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getCursor(workspaceId: string): Promise<ISyncCursor> {
    if (!this.hasIndexedDb) {
      return this.memoryCursors.get(workspaceId) ?? { nodeCursor: 0, documentCursor: 0 };
    }
    const db = await this.openDb();
    return new Promise<ISyncCursor>((resolve, reject) => {
      const tx = db.transaction(STORE_CURSORS, 'readonly');
      const req = tx.objectStore(STORE_CURSORS).get(workspaceId);
      req.onsuccess = () => {
        const record = req.result as ICursorRecord | undefined;
        resolve(
          record
            ? { nodeCursor: record.nodeCursor, documentCursor: record.documentCursor }
            : { nodeCursor: 0, documentCursor: 0 },
        );
      };
      req.onerror = () => reject(req.error);
    });
  }

  async setCursor(workspaceId: string, cursor: ISyncCursor): Promise<void> {
    if (!this.hasIndexedDb) {
      this.memoryCursors.set(workspaceId, cursor);
      return;
    }
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CURSORS, 'readwrite');
      tx.objectStore(STORE_CURSORS).put({
        workspaceId,
        nodeCursor: cursor.nodeCursor,
        documentCursor: cursor.documentCursor,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
