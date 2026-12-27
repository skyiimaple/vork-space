import { z } from 'zod';

export const NODE_TYPES = [
  'space',
  'page',
  'channel',
  'message',
  'database',
  'record',
  'file',
] as const;

export type NodeKindType = (typeof NODE_TYPES)[number];

export type SpaceWorkspaceRoleType = 'owner' | 'editor' | 'viewer';

export interface IWorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  avatar: string | null;
  ownerId: number;
  role: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface IWorkspaceMember {
  userId: number;
  username: string;
  displayName: string;
  email?: string | null;
  role: string;
  color: string;
  joinedAt: string;
}

export interface IWorkspaceInvite {
  code: string;
  workspaceId: string;
  role: 'editor' | 'viewer';
  createdBy: number;
  creatorName: string;
  maxUses: number;
  usedCount: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface ISpacePlugin {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  icon: string;
  htmlContent: string;
  defaultHeight: number;
  createdBy: number;
  creatorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface IYjsAwarenessFrame {
  workspaceId: string;
  documentId: string;
  clientId: string;
  userId: number;
  updateBase64: string;
  updatedAt: number;
}

export interface INodeRecord {
  id: string;
  workspaceId: string;
  parentId: string | null;
  rootId: string;
  type: NodeKindType;
  title: string;
  icon: string | null;
  attributes: Record<string, unknown>;
  sortOrder: number;
  revision: number;
  createdBy: number;
  updatedBy: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ISyncCursor {
  nodeCursor: number;
  documentCursor: number;
}

export interface IPresenceState {
  clientId: string;
  userId: number;
  displayName: string;
  color: string;
  activeNodeId: string | null;
  cursor: { anchor: number; head: number } | null;
  status: 'online' | 'away';
  updatedAt: number;
}

export interface IWorkspaceSnapshot {
  workspace: Omit<IWorkspaceSummary, 'role' | 'color'>;
  members: IWorkspaceMember[];
  nodes: INodeRecord[];
  cursor: ISyncCursor;
  presence: IPresenceState[];
}

export interface IDocumentUpdateEntry {
  revision: number;
  documentId: string;
  updateBase64: string;
  clientMutationId?: string | null;
  actorId: number;
  createdAt: string;
}

export interface IDocumentSnapshot {
  documentId: string;
  workspaceId: string;
  node: INodeRecord;
  contentJson: Record<string, unknown>;
  yjsStateBase64: string;
  updates: Array<{
    revision: number;
    updateBase64: string;
    actorId: number;
    createdAt: string;
  }>;
  revision: number;
  yjsFrames?: IYjsAwarenessFrame[];
}

export const mutationItemSchema = z.discriminatedUnion('kind', [
  z.object({
    mutationId: z.string().min(4).max(96),
    kind: z.literal('node.create'),
    payload: z.object({
      id: z.string().min(4).max(64),
      parentId: z.string().min(4).max(64).nullable().optional(),
      rootId: z.string().min(4).max(64).optional(),
      type: z.enum(NODE_TYPES),
      title: z.string().max(240),
      icon: z.string().max(64).nullable().optional(),
      attributes: z.record(z.string(), z.unknown()).default({}),
      sortOrder: z.number().int().default(0),
    }),
  }),
  z.object({
    mutationId: z.string().min(4).max(96),
    kind: z.literal('node.update'),
    payload: z.object({
      id: z.string().min(4).max(64),
      parentId: z.string().min(4).max(64).nullable().optional(),
      title: z.string().max(240).optional(),
      icon: z.string().max(64).nullable().optional(),
      attributes: z.record(z.string(), z.unknown()).optional(),
      sortOrder: z.number().int().optional(),
    }),
  }),
  z.object({
    mutationId: z.string().min(4).max(96),
    kind: z.literal('node.delete'),
    payload: z.object({
      id: z.string().min(4).max(64),
    }),
  }),
  z.object({
    mutationId: z.string().min(4).max(96),
    kind: z.literal('document.update'),
    payload: z.object({
      documentId: z.string().min(4).max(64),
      updateBase64: z.string().min(1),
      contentJson: z.record(z.string(), z.unknown()).optional(),
    }),
  }),
]);

export type SpaceMutationType = z.infer<typeof mutationItemSchema>;

export interface IQueuedMutation {
  mutation: SpaceMutationType;
  workspaceId: string;
  createdAt: number;
  retries: number;
}

export interface ITreeNodeItem {
  id: string;
  label: string;
  icon: string;
  type: NodeKindType;
  parentId: string | null;
  children: ITreeNodeItem[];
}

export function generateSpaceId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`;
}

export function getDefaultNodeIcon(type: NodeKindType): string {
  switch (type) {
    case 'space':
      return 'folder';
    case 'page':
      return 'file-text';
    case 'channel':
      return 'message-square';
    case 'database':
      return 'database';
    case 'file':
      return 'paperclip';
    case 'message':
      return 'message-circle';
    case 'record':
      return 'table';
  }
}

export function buildSidebarTree(nodes: readonly INodeRecord[]): ITreeNodeItem[] {
  const sidebarNodes = nodes.filter(
    (node) => !node.deletedAt && node.type !== 'message' && node.type !== 'record',
  );
  const byId = new Map<string, ITreeNodeItem>();

  for (const node of sidebarNodes) {
    byId.set(node.id, {
      id: node.id,
      label: node.title || '未命名',
      icon: node.icon || getDefaultNodeIcon(node.type),
      type: node.type,
      parentId: node.parentId,
      children: [],
    });
  }

  const roots: ITreeNodeItem[] = [];
  for (const node of sidebarNodes) {
    const item = byId.get(node.id);
    if (!item) continue;
    if (node.parentId && byId.has(node.parentId)) {
      byId.get(node.parentId)!.children.push(item);
    } else {
      roots.push(item);
    }
  }

  return roots;
}

export function buildNodeBreadcrumbs(
  nodes: readonly INodeRecord[],
  targetNodeId: string | null,
): INodeRecord[] {
  if (!targetNodeId) return [];
  const map = new Map<string, INodeRecord>();
  for (const node of nodes) {
    map.set(node.id, node);
  }
  const trail: INodeRecord[] = [];
  let cursor = map.get(targetNodeId);
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id);
    trail.unshift(cursor);
    cursor = cursor.parentId ? map.get(cursor.parentId) : undefined;
  }
  return trail;
}
