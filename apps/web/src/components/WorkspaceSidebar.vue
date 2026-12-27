<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  VAvatar,
  VButton,
  VContextMenu,
  VIcon,
  VIconButton,
  VSidebar,
  VTree,
  type VContextMenuItem,
  type VTreeNode,
} from 'vork-ui';
import type { ITreeNodeItem, NodeKindType } from '@vork-stack/space-core';
import { useAuthStore } from '@/store/auth-store';
import { useWorkspaceStore } from '@/store/workspace-store';

const emit = defineEmits<{
  'open-command': [];
  'open-members': [];
  'open-join-workspace': [tab: 'join' | 'create'];
  'request-create': [payload: { parentId: string | null; defaultType: NodeKindType }];
  'request-rename': [nodeId: string];
  'request-delete': [nodeId: string];
  logout: [];
}>();

const auth = useAuthStore();
const workspaceStore = useWorkspaceStore();
const switcherOpen = ref(false);
const contextNode = ref<ITreeNodeItem | null>(null);
const contextMenuRef = ref<InstanceType<typeof VContextMenu> | null>(null);

const contextMenuItems = computed<VContextMenuItem[]>(() => {
  const target = contextNode.value;
  if (!target) return [];
  return [
    { key: 'new-page', label: '新建子页面', icon: 'file-plus', shortcut: 'P' },
    { key: 'new-channel', label: '新建讨论频道', icon: 'message-square', shortcut: 'C' },
    { key: 'sep-1', separator: true },
    { key: 'rename', label: '重命名', icon: 'edit', shortcut: 'F2' },
    { key: 'delete', label: '删除节点', icon: 'trash', danger: true },
  ];
});

function handleSelectTreeNode(node: VTreeNode): void {
  workspaceStore.selectNode(String(node.id));
}

function handleNodeContextMenu(node: ITreeNodeItem, event: MouseEvent): void {
  event.preventDefault();
  contextNode.value = node;
  void contextMenuRef.value?.openAt(event.clientX, event.clientY);
}

function handleContextAction(key: string): void {
  const target = contextNode.value;
  if (!target) return;
  if (key === 'new-page') {
    emit('request-create', { parentId: target.id, defaultType: 'page' });
  } else if (key === 'new-channel') {
    emit('request-create', { parentId: target.id, defaultType: 'channel' });
  } else if (key === 'rename') {
    emit('request-rename', target.id);
  } else if (key === 'delete') {
    emit('request-delete', target.id);
  }
}

async function handleSwitchWorkspace(workspaceId: string): Promise<void> {
  switcherOpen.value = false;
  if (workspaceId === workspaceStore.activeWorkspaceId) return;
  await workspaceStore.switchWorkspace(workspaceId);
}
</script>

<template>
  <v-sidebar class="vs-sidebar">
    <template #brand>
      <div class="vs-sidebar__brand-wrap">
        <button
          type="button"
          class="vs-sidebar__brand"
          :aria-expanded="switcherOpen"
          @click="switcherOpen = !switcherOpen"
        >
          <v-icon name="brand-vork" :size="22" />
          <div class="vs-sidebar__brand-text">
            <span class="vs-sidebar__ws-name">
              {{ workspaceStore.activeWorkspace?.name || 'Vork Space' }}
            </span>
            <span class="vs-sidebar__ws-sub">
              {{ auth.offlineMode ? '本地优先离线模式' : 'Vork Server 实时协同' }}
            </span>
          </div>
          <v-icon name="chevron-down" :size="14" class="vs-sidebar__chevron" />
        </button>

        <div v-if="switcherOpen" class="vs-sidebar__switcher">
          <div class="vs-sidebar__switcher-title">我的协作空间</div>
          <button
            v-for="ws in workspaceStore.workspaces"
            :key="ws.id"
            type="button"
            class="vs-sidebar__ws-option"
            :class="{ 'is-active': ws.id === workspaceStore.activeWorkspaceId }"
            @click="handleSwitchWorkspace(ws.id)"
          >
            <span class="vs-sidebar__ws-dot" :style="{ background: ws.color }" />
            <span class="vs-sidebar__ws-option-name">{{ ws.name }}</span>
          </button>

          <div class="vs-sidebar__switcher-actions">
            <button
              type="button"
              class="vs-sidebar__switcher-action"
              @click="
                switcherOpen = false;
                emit('open-join-workspace', 'join');
              "
            >
              <v-icon name="plus" :size="13" />
              <span>通过邀请码加入</span>
            </button>
            <button
              type="button"
              class="vs-sidebar__switcher-action"
              @click="
                switcherOpen = false;
                emit('open-join-workspace', 'create');
              "
            >
              <v-icon name="folder" :size="13" />
              <span>新建协作工作区</span>
            </button>
            <button
              type="button"
              class="vs-sidebar__switcher-action"
              @click="
                switcherOpen = false;
                emit('open-members');
              "
            >
              <v-icon name="users" :size="13" />
              <span>成员与邀请管理</span>
            </button>
          </div>
        </div>
      </div>
    </template>

    <div class="vs-sidebar__body">
      <div class="vs-sidebar__actions">
        <button type="button" class="vs-sidebar__search-btn" @click="emit('open-command')">
          <v-icon name="search" :size="14" />
          <span>搜索文档或命令…</span>
          <kbd>⌘K</kbd>
        </button>
      </div>

      <div class="vs-sidebar__section-head">
        <span>空间目录</span>
        <v-icon-button
          icon="plus"
          size="sm"
          label="新建文档或空间"
          @click="emit('request-create', { parentId: null, defaultType: 'space' })"
        />
      </div>

      <div class="vs-sidebar__tree-wrap">
        <v-tree
          :nodes="workspaceStore.sidebarTree"
          :selected-id="workspaceStore.activeNodeId"
          default-expand-all
          @select="handleSelectTreeNode"
        >
          <template #node="{ node }">
            <div
              class="vs-sidebar__node-row"
              @contextmenu.stop="handleNodeContextMenu(node as unknown as ITreeNodeItem, $event)"
            >
              <span class="vs-sidebar__node-label">{{ node.label }}</span>
              <button
                type="button"
                class="vs-sidebar__node-add"
                title="新建子页面"
                @click.stop="
                  emit('request-create', { parentId: String(node.id), defaultType: 'page' })
                "
              >
                <v-icon name="plus" :size="12" />
              </button>
            </div>
          </template>
        </v-tree>
      </div>

      <v-context-menu
        ref="contextMenuRef"
        :items="contextMenuItems"
        @select="handleContextAction"
      />
    </div>

    <template #footer>
      <div class="vs-sidebar__footer">
        <div class="vs-sidebar__user">
          <v-avatar
            :name="auth.user?.displayName || '协作者'"
            :color="workspaceStore.currentUserColor"
            size="sm"
            :status="workspaceStore.syncStatus.connection === 'offline' ? 'away' : 'online'"
          />
          <div class="vs-sidebar__user-meta">
            <span class="vs-sidebar__user-name">{{ auth.user?.displayName || '本地协作者' }}</span>
            <span class="vs-sidebar__user-role">{{ auth.user?.username || 'offline' }}</span>
          </div>
        </div>
        <v-button variant="ghost" size="sm" @click="emit('logout')">切换账号</v-button>
      </div>
    </template>
  </v-sidebar>
</template>

<style scoped lang="scss">
@use '@/styles/variables.scss' as *;

.vs-sidebar__brand-wrap {
  position: relative;
  width: 100%;
}

.vs-sidebar__brand {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 4px 6px;
  border: none;
  border-radius: $radius-md;
  background: transparent;
  cursor: pointer;
  text-align: left;

  &:hover {
    background: $color-bg-hover;
  }
}

.vs-sidebar__brand-text {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.vs-sidebar__chevron {
  color: $color-text-muted;
  flex-shrink: 0;
}

.vs-sidebar__ws-name {
  font-size: 13.5px;
  font-weight: 600;
  color: $color-text-primary;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vs-sidebar__ws-sub {
  font-size: 11px;
  color: $color-text-muted;
}

.vs-sidebar__switcher {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  z-index: 40;
  padding: 8px;
  border-radius: $radius-md;
  border: 1px solid $color-border;
  background: $color-bg-surface;
  box-shadow: 0 10px 30px rgba(15, 23, 42, 0.14);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.vs-sidebar__switcher-title {
  padding: 2px 6px 4px;
  font-size: 11px;
  font-weight: 600;
  color: $color-text-muted;
}

.vs-sidebar__ws-option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: none;
  border-radius: $radius-sm;
  background: transparent;
  color: $color-text-primary;
  font-size: 12.5px;
  cursor: pointer;
  text-align: left;

  &:hover {
    background: $color-bg-hover;
  }

  &.is-active {
    background: $color-bg-elevated;
    font-weight: 600;
  }
}

.vs-sidebar__ws-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;
}

.vs-sidebar__ws-option-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vs-sidebar__switcher-actions {
  margin-top: 4px;
  padding-top: 6px;
  border-top: 1px solid $color-border-subtle;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.vs-sidebar__switcher-action {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: none;
  border-radius: $radius-sm;
  background: transparent;
  color: $color-text-secondary;
  font-size: 12px;
  cursor: pointer;
  text-align: left;

  &:hover {
    background: $color-bg-hover;
    color: $color-text-primary;
  }
}

.vs-sidebar__body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 8px;
  flex: 1;
  min-height: 0;
}

.vs-sidebar__search-btn {
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border-radius: $radius-md;
  border: 1px solid $color-border;
  background: $color-bg-surface;
  color: $color-text-muted;
  font-size: 12.5px;
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;

  span {
    flex: 1;
    text-align: left;
  }

  kbd {
    font-family: var(--vk-font-mono);
    font-size: 11px;
    padding: 1px 5px;
    border-radius: 4px;
    background: $color-bg-elevated;
  }

  &:hover {
    border-color: var(--vk-border-strong);
    color: $color-text-primary;
  }
}

.vs-sidebar__section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 6px 0;
  font-size: 11.5px;
  font-weight: 600;
  color: $color-text-muted;
}

.vs-sidebar__tree-wrap {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}

.vs-sidebar__node-row {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;

  &:hover .vs-sidebar__node-add {
    opacity: 1;
  }
}

.vs-sidebar__node-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vs-sidebar__node-add {
  opacity: 0;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: $radius-sm;
  background: transparent;
  color: $color-text-muted;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;

  &:hover {
    background: $color-bg-hover;
    color: $color-text-primary;
  }
}

.vs-sidebar__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px;
  border-top: 1px solid $color-border-subtle;
}

.vs-sidebar__user {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.vs-sidebar__user-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.vs-sidebar__user-name {
  font-size: 12.5px;
  font-weight: 600;
  color: $color-text-primary;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vs-sidebar__user-role {
  font-size: 11px;
  color: $color-text-muted;
}
</style>
