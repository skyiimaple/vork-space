import { computed, ref, shallowRef } from 'vue';
import { defineStore } from 'pinia';
import {
  buildNodeBreadcrumbs,
  buildSidebarTree,
  type INodeRecord,
  type IPresenceState,
  type ITreeNodeItem,
  type IWorkspaceInvite,
  type IWorkspaceMember,
  type IWorkspaceSummary,
  type NodeKindType,
} from '@vork-stack/space-core';
import {
  VorkSpaceTransport,
  SpaceSyncEngine,
  type ISyncEngineStatus,
} from '@vork-stack/space-client';
import { OFFLINE_DEMO_WORKSPACE_ID } from '@/constants/space-constants';
import { useAuthStore } from './auth-store';

function createOfflineStarterNodes(workspaceId: string): INodeRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'sp_demo_root',
      workspaceId,
      parentId: null,
      rootId: 'sp_demo_root',
      type: 'space',
      title: '产品研发空间',
      icon: 'folder',
      attributes: { description: '本地优先协同空间' },
      sortOrder: 0,
      revision: 1,
      createdBy: 1,
      updatedBy: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'pg_demo_welcome',
      workspaceId,
      parentId: 'sp_demo_root',
      rootId: 'sp_demo_root',
      type: 'page',
      title: '欢迎使用 Vork Space',
      icon: 'file-text',
      attributes: { summary: '基于 Vue 3 + vork-ui + Tiptap + Yjs 的本地优先协作空间' },
      sortOrder: 0,
      revision: 2,
      createdBy: 1,
      updatedBy: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'pg_demo_arch',
      workspaceId,
      parentId: 'pg_demo_welcome',
      rootId: 'sp_demo_root',
      type: 'page',
      title: 'Local-First 同步架构设计',
      icon: 'layers',
      attributes: { summary: '游标增量同步、离线队列与 Yjs CRDT 合并说明' },
      sortOrder: 1,
      revision: 3,
      createdBy: 1,
      updatedBy: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'ch_demo_general',
      workspaceId,
      parentId: 'sp_demo_root',
      rootId: 'sp_demo_root',
      type: 'channel',
      title: '研发动态',
      icon: 'message-square',
      attributes: { topic: '团队讨论与变更广播频道' },
      sortOrder: 2,
      revision: 4,
      createdBy: 1,
      updatedBy: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'msg_demo_hello',
      workspaceId,
      parentId: 'ch_demo_general',
      rootId: 'sp_demo_root',
      type: 'message',
      title: '',
      icon: null,
      attributes: {
        body: '欢迎体验 Vork Space！你可以直接在左侧树右键新建文档或频道，或在文档中输入 `/` 唤出斜杠菜单。',
        authorName: 'Vork 助手',
      },
      sortOrder: 0,
      revision: 5,
      createdBy: 1,
      updatedBy: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  ];
}

export const useWorkspaceStore = defineStore('workspace', () => {
  const auth = useAuthStore();

  const transport = new VorkSpaceTransport({
    baseUrl: '/api/v1',
    getToken: () => auth.token,
  });
  const engine = shallowRef<SpaceSyncEngine>(new SpaceSyncEngine({ transport }));

  const workspaces = ref<IWorkspaceSummary[]>([]);
  const activeWorkspaceId = ref<string | null>(null);
  const nodes = ref<INodeRecord[]>([]);
  const activeNodeId = ref<string | null>(null);
  const members = ref<IWorkspaceMember[]>([]);
  const invites = ref<IWorkspaceInvite[]>([]);
  const presence = ref<IPresenceState[]>([]);
  const syncStatus = ref<ISyncEngineStatus>(engine.value.getStatus());
  const initializing = ref(false);

  let unsubscribeEngine: (() => void) | null = null;
  let unsubscribePresence: (() => void) | null = null;
  let awarenessTimer: ReturnType<typeof setInterval> | null = null;

  const activeWorkspace = computed<IWorkspaceSummary | null>(
    () => workspaces.value.find((w) => w.id === activeWorkspaceId.value) ?? null,
  );

  const currentMemberRole = computed<string>(() => {
    const uid = auth.user?.id;
    const found = uid ? members.value.find((m) => m.userId === uid) : null;
    return found?.role ?? activeWorkspace.value?.role ?? 'member';
  });

  const canManageMembers = computed<boolean>(
    () =>
      !auth.offlineMode &&
      (currentMemberRole.value === 'owner' || currentMemberRole.value === 'admin'),
  );

  const currentUserColor = computed<string>(() => {
    const uid = auth.user?.id;
    const found = uid ? members.value.find((m) => m.userId === uid) : null;
    return found?.color ?? activeWorkspace.value?.color ?? '#f97316';
  });

  const sidebarTree = computed<ITreeNodeItem[]>(() => buildSidebarTree(nodes.value));

  const activeNode = computed<INodeRecord | null>(
    () => nodes.value.find((n) => n.id === activeNodeId.value) ?? null,
  );

  const breadcrumbs = computed<INodeRecord[]>(() =>
    buildNodeBreadcrumbs(nodes.value, activeNodeId.value),
  );

  async function refreshLocalState(): Promise<void> {
    nodes.value = await engine.value.getNodes();
    members.value = engine.value.getMembers();
    presence.value = engine.value.getPresence();
    syncStatus.value = engine.value.getStatus();

    if (!activeNodeId.value || !nodes.value.some((n) => n.id === activeNodeId.value)) {
      const firstPage = nodes.value.find((n) => n.type === 'page') ?? nodes.value[0] ?? null;
      activeNodeId.value = firstPage?.id ?? null;
    }
  }

  function bindEngineListeners(): void {
    unsubscribeEngine?.();
    unsubscribePresence?.();
    unsubscribeEngine = engine.value.subscribe(() => {
      void refreshLocalState();
    });
    unsubscribePresence = engine.value.onPresenceChange((list) => {
      presence.value = list;
    });
  }

  function startAwarenessHeartbeat(): void {
    if (awarenessTimer) clearInterval(awarenessTimer);
    if (auth.offlineMode) return;
    awarenessTimer = setInterval(() => {
      void engine.value.sendAwareness(activeNodeId.value, 'online');
    }, 15_000);
  }

  async function bootstrap(): Promise<void> {
    initializing.value = true;
    bindEngineListeners();

    try {
      if (auth.offlineMode) {
        const now = new Date().toISOString();
        workspaces.value = [
          {
            id: OFFLINE_DEMO_WORKSPACE_ID,
            name: 'Vork 本地协作空间',
            slug: 'local-demo',
            description: '离线本地优先演示工作区（所有改动实时落盘到 IndexedDB）',
            avatar: null,
            ownerId: 1,
            role: 'owner',
            color: '#f97316',
            createdAt: now,
            updatedAt: now,
          },
        ];
        const existing = await engine.value.store.getNodes(OFFLINE_DEMO_WORKSPACE_ID);
        if (existing.length === 0) {
          await engine.value.store.upsertNodes(createOfflineStarterNodes(OFFLINE_DEMO_WORKSPACE_ID));
        }
        await switchWorkspace(OFFLINE_DEMO_WORKSPACE_ID);
        return;
      }

      const list = await transport.listWorkspaces();
      workspaces.value = list;
      if (list[0]) {
        await switchWorkspace(list[0].id);
      }
    } finally {
      initializing.value = false;
    }
  }

  async function switchWorkspace(workspaceId: string): Promise<void> {
    activeWorkspaceId.value = workspaceId;
    activeNodeId.value = null;
    invites.value = [];
    await engine.value.connectWorkspace(workspaceId, !auth.offlineMode);
    await refreshLocalState();
    startAwarenessHeartbeat();
    if (!auth.offlineMode) {
      void engine.value.sendAwareness(activeNodeId.value, 'online');
    }
  }

  async function createWorkspace(name: string, description?: string): Promise<IWorkspaceSummary> {
    if (auth.offlineMode) {
      throw new Error('离线模式下无法创建远端工作区');
    }
    const created = await transport.createWorkspace({ name, description });
    workspaces.value = [created, ...workspaces.value.filter((w) => w.id !== created.id)];
    await switchWorkspace(created.id);
    return created;
  }

  async function loadInvites(): Promise<void> {
    if (!activeWorkspaceId.value || !canManageMembers.value) {
      invites.value = [];
      return;
    }
    invites.value = await transport.listInvites(activeWorkspaceId.value);
  }

  async function addMemberByIdentifier(
    identifier: string,
    role: 'admin' | 'member' = 'member',
  ): Promise<void> {
    if (!activeWorkspaceId.value || auth.offlineMode) return;
    const nextMembers = await transport.addMember(activeWorkspaceId.value, { identifier, role });
    engine.value.setMembers(nextMembers);
    members.value = nextMembers;
  }

  async function removeWorkspaceMember(userId: number): Promise<void> {
    if (!activeWorkspaceId.value || auth.offlineMode) return;
    const wsId = activeWorkspaceId.value;
    await transport.removeMember(wsId, userId);
    if (userId === auth.user?.id) {
      workspaces.value = workspaces.value.filter((w) => w.id !== wsId);
      if (workspaces.value[0]) {
        await switchWorkspace(workspaces.value[0].id);
      } else {
        await bootstrap();
      }
      return;
    }
    const nextMembers = await engine.value.refreshMembers();
    members.value = nextMembers;
  }

  async function createWorkspaceInvite(options?: {
    role?: 'admin' | 'member';
    maxUses?: number;
    expiresInHours?: number;
  }): Promise<IWorkspaceInvite> {
    if (!activeWorkspaceId.value || auth.offlineMode) {
      throw new Error('当前无法生成邀请码');
    }
    const created = await transport.createInvite(activeWorkspaceId.value, options);
    invites.value = [created, ...invites.value];
    return created;
  }

  async function revokeWorkspaceInvite(code: string): Promise<void> {
    if (!activeWorkspaceId.value || auth.offlineMode) return;
    await transport.revokeInvite(activeWorkspaceId.value, code);
    invites.value = invites.value.filter((item) => item.code !== code);
  }

  async function joinWorkspaceByInvite(code: string): Promise<IWorkspaceSummary> {
    if (auth.offlineMode) {
      throw new Error('请先登录 Vork Server 账号再通过邀请码加入工作区');
    }
    const joined = await transport.joinByInvite(code);
    workspaces.value = [joined, ...workspaces.value.filter((w) => w.id !== joined.id)];
    await switchWorkspace(joined.id);
    return joined;
  }

  function selectNode(nodeId: string): void {
    activeNodeId.value = nodeId;
    if (!auth.offlineMode) {
      void engine.value.sendAwareness(nodeId, 'online');
    }
  }

  async function createNode(input: {
    parentId: string | null;
    type: NodeKindType;
    title: string;
    attributes?: Record<string, unknown>;
  }): Promise<INodeRecord> {
    const parent = input.parentId ? nodes.value.find((n) => n.id === input.parentId) : null;
    const created = await engine.value.createNode({
      parentId: input.parentId,
      rootId: parent?.rootId ?? input.parentId ?? undefined,
      type: input.type,
      title: input.title,
      attributes: input.attributes,
      sortOrder: nodes.value.filter((n) => n.parentId === input.parentId).length,
      actorId: auth.user?.id ?? 1,
    });
    await refreshLocalState();
    if (created.type === 'page' || created.type === 'channel') {
      selectNode(created.id);
    }
    return created;
  }

  async function renameNode(nodeId: string, title: string): Promise<void> {
    await engine.value.updateNode({
      id: nodeId,
      title: title.trim() || '未命名',
      actorId: auth.user?.id ?? 1,
    });
    await refreshLocalState();
  }

  async function removeNode(nodeId: string): Promise<void> {
    await engine.value.deleteNode(nodeId, auth.user?.id ?? 1);
    await refreshLocalState();
  }

  function dispose(): void {
    if (awarenessTimer) {
      clearInterval(awarenessTimer);
      awarenessTimer = null;
    }
    unsubscribeEngine?.();
    unsubscribePresence?.();
    engine.value.disconnect();
  }

  return {
    engine,
    workspaces,
    activeWorkspaceId,
    activeWorkspace,
    currentMemberRole,
    canManageMembers,
    currentUserColor,
    nodes,
    sidebarTree,
    activeNodeId,
    activeNode,
    breadcrumbs,
    members,
    invites,
    presence,
    syncStatus,
    initializing,
    bootstrap,
    switchWorkspace,
    createWorkspace,
    loadInvites,
    addMemberByIdentifier,
    removeWorkspaceMember,
    createWorkspaceInvite,
    revokeWorkspaceInvite,
    joinWorkspaceByInvite,
    selectNode,
    createNode,
    renameNode,
    removeNode,
    dispose,
  };
});
