<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  VAppShell,
  VCommandPalette,
  VConfirmDialog,
  VToastHost,
  useConfirm,
  useToast,
  type VCommandItem,
} from 'vork-ui';
import { getDefaultNodeIcon, type NodeKindType } from '@vork-stack/space-core';
import { SPACE_STORAGE_KEYS } from '@/constants/space-constants';
import { useAuthStore } from '@/store/auth-store';
import { useWorkspaceStore } from '@/store/workspace-store';
import WorkspaceSidebar from '@/components/WorkspaceSidebar.vue';
import WorkspaceTopbar from '@/components/WorkspaceTopbar.vue';
import CreateNodeModal from '@/components/CreateNodeModal.vue';
import WorkspaceMembersModal from '@/components/WorkspaceMembersModal.vue';
import WorkspacePluginsModal from '@/components/WorkspacePluginsModal.vue';
import JoinWorkspaceModal from '@/components/JoinWorkspaceModal.vue';

const router = useRouter();
const auth = useAuthStore();
const workspaceStore = useWorkspaceStore();
const toast = useToast();
const { confirm } = useConfirm();

const commandOpen = ref(false);
const createModalOpen = ref(false);
const membersModalOpen = ref(false);
const pluginsModalOpen = ref(false);
const joinModalOpen = ref(false);
const joinModalTab = ref<'join' | 'create'>('join');
const createParentId = ref<string | null>(null);
const createDefaultType = ref<NodeKindType>('page');

const commandItems = computed<VCommandItem[]>(() => {
  const nodeItems: VCommandItem[] = workspaceStore.nodes
    .filter((n) => n.type === 'page' || n.type === 'channel')
    .map((n) => ({
      id: `node:${n.id}`,
      label: n.title || '未命名',
      group: n.type === 'page' ? '文档页面' : '讨论频道',
      icon: n.icon || getDefaultNodeIcon(n.type),
    }));
  return [
    {
      id: 'action:ai-assistant',
      label: '打开个人 AI 助手（仅自己可见）',
      group: '快捷操作',
      icon: 'bot',
    },
    { id: 'action:plugins', label: '管理 VorkHub 空间插件', group: '快捷操作', icon: 'code' },
    { id: 'action:new-page', label: '新建文档页面', group: '快捷操作', icon: 'file-plus' },
    { id: 'action:new-channel', label: '新建讨论频道', group: '快捷操作', icon: 'message-square' },
    { id: 'action:members', label: '成员与邀请管理', group: '多人协作', icon: 'users' },
    { id: 'action:join-ws', label: '通过邀请码加入工作区', group: '多人协作', icon: 'plus' },
    ...nodeItems,
  ];
});

function handleGlobalKeydown(event: KeyboardEvent): void {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    commandOpen.value = !commandOpen.value;
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleGlobalKeydown);
});

function openCreateModal(payload: { parentId: string | null; defaultType: NodeKindType }): void {
  createParentId.value = payload.parentId;
  createDefaultType.value = payload.defaultType;
  createModalOpen.value = true;
}

function openJoinWorkspace(tab: 'join' | 'create'): void {
  joinModalTab.value = tab;
  joinModalOpen.value = true;
}

async function handleCreateSubmit(payload: { type: NodeKindType; title: string }): Promise<void> {
  await workspaceStore.createNode({
    parentId: createParentId.value,
    type: payload.type,
    title: payload.title,
  });
  toast.success(`已创建「${payload.title}」`);
}

function handleCommandSelect(item: VCommandItem): void {
  if (item.id === 'action:ai-assistant') {
    workspaceStore.openAiAssistant();
    return;
  }
  if (item.id === 'action:plugins') {
    pluginsModalOpen.value = true;
    return;
  }
  if (item.id === 'action:new-page') {
    openCreateModal({ parentId: workspaceStore.activeNode?.parentId ?? null, defaultType: 'page' });
    return;
  }
  if (item.id === 'action:new-channel') {
    openCreateModal({
      parentId: workspaceStore.activeNode?.parentId ?? null,
      defaultType: 'channel',
    });
    return;
  }
  if (item.id === 'action:members') {
    membersModalOpen.value = true;
    return;
  }
  if (item.id === 'action:join-ws') {
    openJoinWorkspace('join');
    return;
  }
  if (item.id.startsWith('node:')) {
    workspaceStore.selectNode(item.id.slice(5));
  }
}

async function handleRequestRename(nodeId: string): Promise<void> {
  const target = workspaceStore.nodes.find((n) => n.id === nodeId);
  if (!target) return;
  const next = window.prompt('输入新名称', target.title);
  if (next && next.trim()) {
    await workspaceStore.renameNode(nodeId, next.trim());
    toast.success('已更新名称');
  }
}

async function handleRequestDelete(nodeId: string): Promise<void> {
  const target = workspaceStore.nodes.find((n) => n.id === nodeId);
  if (!target) return;
  const confirmed = await confirm({
    title: `删除「${target.title || '未命名'}」？`,
    description: '删除操作会同步移除该节点及其子节点，确认继续？',
    danger: true,
    confirmText: '确认删除',
  });
  if (confirmed) {
    await workspaceStore.removeNode(nodeId);
    toast.info('已删除节点');
  }
}

async function handleLogout(): Promise<void> {
  workspaceStore.dispose();
  auth.logout();
  await router.replace('/login');
}
</script>

<template>
  <v-app-shell collapse-mode="hidden" :storage-key="SPACE_STORAGE_KEYS.sidebarCollapsed">
    <template #sidebar>
      <workspace-sidebar
        @open-command="commandOpen = true"
        @open-members="membersModalOpen = true"
        @open-plugins="pluginsModalOpen = true"
        @open-join-workspace="openJoinWorkspace"
        @request-create="openCreateModal"
        @request-rename="handleRequestRename"
        @request-delete="handleRequestDelete"
        @logout="handleLogout"
      />
    </template>

    <template #topbar>
      <workspace-topbar
        @open-members="membersModalOpen = true"
        @create-page="
          openCreateModal({
            parentId:
              workspaceStore.activeNode?.type === 'space'
                ? workspaceStore.activeNode.id
                : (workspaceStore.activeNode?.parentId ?? null),
            defaultType: 'page',
          })
        "
      />
    </template>

    <slot :open-create-modal="openCreateModal" />

    <v-command-palette
      v-model:open="commandOpen"
      :items="commandItems"
      placeholder="搜索文档、频道或执行命令…"
      @select="handleCommandSelect"
    />

    <create-node-modal
      v-model:open="createModalOpen"
      :default-type="createDefaultType"
      @submit="handleCreateSubmit"
    />

    <workspace-members-modal
      v-model:open="membersModalOpen"
      @open-join="openJoinWorkspace('join')"
    />

    <workspace-plugins-modal v-model:open="pluginsModalOpen" />

    <join-workspace-modal v-model:open="joinModalOpen" :default-tab="joinModalTab" />

    <v-confirm-dialog />
    <v-toast-host />
  </v-app-shell>
</template>
