import * as Y from 'yjs';
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from 'y-protocols/awareness';

export const REMOTE_ORIGIN = 'vork-space-remote';
export const HYDRATE_ORIGIN = 'vork-space-hydrate';

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export class SpaceYDocSession {
  readonly doc: Y.Doc;
  readonly awareness: Awareness;
  readonly documentId: string;
  private readonly listeners = new Set<(updateBase64: string) => void>();
  private readonly awarenessListeners = new Set<(updateBase64: string) => void>();

  constructor(documentId: string) {
    this.documentId = documentId;
    this.doc = new Y.Doc();
    this.awareness = new Awareness(this.doc);
    this.doc.on('update', this.handleDocUpdate);
    this.awareness.on('update', this.handleAwarenessUpdate);
  }

  private readonly handleDocUpdate = (update: Uint8Array, origin: unknown): void => {
    if (origin === REMOTE_ORIGIN || origin === HYDRATE_ORIGIN) return;
    const encoded = uint8ArrayToBase64(update);
    for (const listener of this.listeners) {
      listener(encoded);
    }
  };

  private readonly handleAwarenessUpdate = (
    changes: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ): void => {
    if (origin === REMOTE_ORIGIN || origin === HYDRATE_ORIGIN) return;
    const changedClients = [...changes.added, ...changes.updated, ...changes.removed];
    if (changedClients.length === 0) return;
    const encoded = uint8ArrayToBase64(encodeAwarenessUpdate(this.awareness, changedClients));
    for (const listener of this.awarenessListeners) {
      listener(encoded);
    }
  };

  onLocalUpdate(listener: (updateBase64: string) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  onLocalAwarenessUpdate(listener: (updateBase64: string) => void): () => void {
    this.awarenessListeners.add(listener);
    return () => {
      this.awarenessListeners.delete(listener);
    };
  }

  applyRemoteUpdate(updateBase64: string): void {
    if (!updateBase64) return;
    const bytes = base64ToUint8Array(updateBase64);
    Y.applyUpdate(this.doc, bytes, REMOTE_ORIGIN);
  }

  applyRemoteAwarenessUpdate(updateBase64: string): void {
    if (!updateBase64) return;
    try {
      const bytes = base64ToUint8Array(updateBase64);
      applyAwarenessUpdate(this.awareness, bytes, REMOTE_ORIGIN);
    } catch {
      // Ignore malformed awareness frame
    }
  }

  hydrateUpdates(updatesBase64: readonly string[]): void {
    for (const item of updatesBase64) {
      if (!item) continue;
      Y.applyUpdate(this.doc, base64ToUint8Array(item), HYDRATE_ORIGIN);
    }
  }

  exportStateAsBase64(): string {
    return uint8ArrayToBase64(Y.encodeStateAsUpdate(this.doc));
  }

  destroy(): void {
    try {
      removeAwarenessStates(this.awareness, [this.doc.clientID], 'local-destroy');
    } catch {
      // Ignore cleanup errors
    }
    this.awareness.off('update', this.handleAwarenessUpdate);
    this.awareness.destroy();
    this.doc.off('update', this.handleDocUpdate);
    this.listeners.clear();
    this.awarenessListeners.clear();
    this.doc.destroy();
  }
}

export { Y, Awareness };
