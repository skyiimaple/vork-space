<script setup lang="ts">
import { computed } from 'vue';
import {
  VAvatarGroup,
  VBadge,
  VBreadcrumb,
  VButton,
  VThemeToggle,
  VTopbar,
  type BadgeTone,
  type VAvatarItem,
  type VBreadcrumbItem,
} from 'vork-ui';
import { getDefaultNodeIcon } from '@vork-stack/space-core';
import { useAuthStore } from '@/store/auth-store';
import { useWorkspaceStore } from '@/store/workspace-store';

const emit = defineEmits<{
  'create-page': [];
  'open-members': [];
}>();

const auth = useAuthStore();
const workspaceStore = useWorkspaceStore();

const breadcrumbItems = computed<VBreadcrumbItem[]>(() => {
  const wsName = workspaceStore.activeWorkspace?.name;
  const items: VBreadcrumbItem[] = [];
  if (wsName) {
    items.push({ key: 'ws-root', label: wsName, icon: 'layers', disabled: true });
  }
  for (const node of workspaceStore.breadcrumbs) {
    items.push({
      key: node.id,
      label: node.title || '未命名',
      icon: node.icon || getDefaultNodeIcon(node.type),
    });
  }
  return items;
});

const presenceAvatars = computed<VAvatarItem[]>(() => {
  if (workspaceStore.presence.length > 0) {
    const dedup = new Map<number, VAvatarItem>();
    for (const p of workspaceStore.presence) {
      if (!dedup.has(p.userId)) {
        dedup.set(p.userId, {
          id: String(p.userId),
          name: p.displayName,
          color: p.color,
          status: p.status,
        });
      }
    }
    return Array.from(dedup.values());
  }
  return [
    {
      id: 'self',
      name: auth.user?.displayName || '本地协作者',
      color: workspaceStore.currentUserColor,
      status: workspaceStore.syncStatus.connection === 'offline' ? 'away' : 'online',
    },
  ];
});

const syncBadge = computed<{ label: string; tone: BadgeTone }>(() => {
  const st = workspaceStore.syncStatus;
  if (auth.offlineMode) {
    return { label: '本地优先（离线模式）', tone: 'info' };
  }
  if (st.connection === 'syncing') {
    return { label: `同步中 (${st.pendingMutations})`, tone: 'accent' };
  }
  if (st.connection === 'reconnecting') {
    return { label: '服务重连中…', tone: 'warning' };
  }
  if (st.connection === 'offline') {
    return {
      label: st.pendingMutations > 0 ? `离线缓存 ${st.pendingMutations} 条` : '离线模式',
      tone: 'warning',
    };
  }
  return { label: '已实时同步', tone: 'success' };
});

function handleBreadcrumbSelect(item: VBreadcrumbItem): void {
  if (item.key === 'ws-root') return;
  workspaceStore.selectNode(item.key);
}
</script>

<template>
  <v-topbar>
    <template #left>
      <v-breadcrumb :items="breadcrumbItems" :max-items="4" @select="handleBreadcrumbSelect" />
    </template>

    <template #right>
      <div class="vs-topbar__right">
        <v-badge v-if="workspaceStore.isReadonly" tone="warning">仅浏览</v-badge>
        <v-badge :tone="syncBadge.tone" dot>{{ syncBadge.label }}</v-badge>
        <button
          type="button"
          class="vs-topbar__presence-btn"
          title="查看成员与邀请"
          @click="emit('open-members')"
        >
          <v-avatar-group :items="presenceAvatars" :max="4" size="xs" />
        </button>
        <v-button variant="secondary" size="sm" icon="users" @click="emit('open-members')">
          成员 ({{ workspaceStore.members.length || 1 }})
        </v-button>
        <v-button
          v-if="workspaceStore.canEdit"
          variant="primary"
          size="sm"
          icon="plus"
          @click="emit('create-page')"
        >
          新建文档
        </v-button>
        <v-theme-toggle />
      </div>
    </template>
  </v-topbar>
</template>

<style scoped lang="scss">
.vs-topbar__right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.vs-topbar__presence-btn {
  border: none;
  background: transparent;
  padding: 0;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
}
</style>
