<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { VButton, VCard, VEmptyState, VIcon, VSkeleton } from 'vork-ui';
import { getDefaultNodeIcon, type INodeRecord } from '@vork-stack/space-core';
import WorkspaceLayout from '@/layouts/WorkspaceLayout.vue';
import AiAssistantWorkspace from '@/components/AiAssistantWorkspace.vue';
import DocumentWorkspace from '@/components/DocumentWorkspace.vue';
import ChannelWorkspace from '@/components/ChannelWorkspace.vue';
import { useWorkspaceStore } from '@/store/workspace-store';

const route = useRoute();
const router = useRouter();
const workspaceStore = useWorkspaceStore();

function normalizeParam(value: string | string[] | undefined): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  return null;
}

const spaceChildren = computed<INodeRecord[]>(() => {
  const current = workspaceStore.activeNode;
  if (!current || current.type !== 'space') return [];
  return workspaceStore.nodes.filter(
    (n) => n.parentId === current.id && n.type !== 'message' && n.type !== 'record',
  );
});

watch(
  () =>
    [
      workspaceStore.initializing,
      workspaceStore.activeWorkspaceId,
      workspaceStore.activeNodeId,
    ] as const,
  ([isInit, wsId, nodeId]) => {
    if (isInit || !wsId) return;
    const currentWsParam = normalizeParam(route.params.workspaceId);
    const currentNodeParam = normalizeParam(route.params.nodeId);
    if (currentWsParam === wsId && currentNodeParam === nodeId) return;

    const target = {
      name: 'workspace' as const,
      params: nodeId ? { workspaceId: wsId, nodeId } : { workspaceId: wsId },
    };

    // 首次补齐空路径或仅补齐默认节点时用 replace，主动切换工作区/文档时用 push 支持浏览器前进后退
    if (!currentWsParam || (currentWsParam === wsId && !currentNodeParam)) {
      void router.replace(target);
    } else {
      void router.push(target);
    }
  },
);

watch(
  () => [normalizeParam(route.params.workspaceId), normalizeParam(route.params.nodeId)] as const,
  ([routeWsId, routeNodeId]) => {
    if (workspaceStore.initializing || !routeWsId) return;
    if (routeWsId !== workspaceStore.activeWorkspaceId) {
      if (workspaceStore.workspaces.some((w) => w.id === routeWsId)) {
        void workspaceStore.switchWorkspace(routeWsId, routeNodeId);
      }
      return;
    }
    if (
      routeNodeId &&
      routeNodeId !== workspaceStore.activeNodeId &&
      workspaceStore.nodes.some((n) => n.id === routeNodeId)
    ) {
      workspaceStore.selectNode(routeNodeId);
    }
  },
);

onMounted(() => {
  const initialWsId = normalizeParam(route.params.workspaceId);
  const initialNodeId = normalizeParam(route.params.nodeId);
  void workspaceStore.bootstrap(initialWsId, initialNodeId);
});

onUnmounted(() => {
  workspaceStore.dispose();
});
</script>

<template>
  <workspace-layout v-slot="{ openCreateModal }">
    <div v-if="workspaceStore.initializing" class="vs-workspace__loading">
      <v-skeleton height="32px" width="40%" />
      <v-skeleton height="18px" width="80%" />
      <v-skeleton height="18px" width="65%" />
    </div>

    <ai-assistant-workspace v-else-if="workspaceStore.activeView === 'ai-assistant'" />

    <document-workspace
      v-else-if="workspaceStore.activeNode?.type === 'page'"
      :node="workspaceStore.activeNode"
      @create-subpage="(parentId) => openCreateModal({ parentId, defaultType: 'page' })"
    />

    <channel-workspace
      v-else-if="workspaceStore.activeNode?.type === 'channel'"
      :node="workspaceStore.activeNode"
    />

    <section v-else-if="workspaceStore.activeNode?.type === 'space'" class="vs-space-overview">
      <header class="vs-space-overview__head">
        <div>
          <h1>{{ workspaceStore.activeNode.title }}</h1>
          <p>
            {{
              typeof workspaceStore.activeNode.attributes.description === 'string'
                ? workspaceStore.activeNode.attributes.description
                : '空间内的协同文档与讨论频道'
            }}
          </p>
        </div>
        <div v-if="workspaceStore.canEdit" class="vs-space-overview__actions">
          <v-button
            variant="primary"
            size="sm"
            icon="file-plus"
            @click="
              openCreateModal({ parentId: workspaceStore.activeNode.id, defaultType: 'page' })
            "
          >
            新建文档
          </v-button>
          <v-button
            variant="outline"
            size="sm"
            icon="message-square"
            @click="
              openCreateModal({ parentId: workspaceStore.activeNode.id, defaultType: 'channel' })
            "
          >
            新建频道
          </v-button>
        </div>
      </header>

      <div v-if="spaceChildren.length > 0" class="vs-space-overview__grid">
        <v-card
          v-for="item in spaceChildren"
          :key="item.id"
          hoverable
          class="vs-space-overview__card"
          @click="workspaceStore.selectNode(item.id)"
        >
          <div class="vs-space-overview__card-row">
            <v-icon :name="item.icon || getDefaultNodeIcon(item.type)" :size="18" />
            <div>
              <h3>{{ item.title || '未命名' }}</h3>
              <span>{{ item.type === 'channel' ? '讨论频道' : '协同文档' }}</span>
            </div>
          </div>
        </v-card>
      </div>

      <v-empty-state
        v-else
        icon="folder"
        title="该空间还没有内容"
        description="点击上方按钮创建第一篇协同文档或讨论频道。"
      />
    </section>

    <v-empty-state
      v-else
      icon="layers"
      title="请选择或新建一个节点"
      description="在左侧目录树点击任意文档或频道，或按 ⌘K 快速跳转。"
    />
  </workspace-layout>
</template>

<style scoped lang="scss">
@use '@/styles/variables.scss' as *;

.vs-workspace__loading {
  max-width: 780px;
  margin: 40px auto;
  padding: 0 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.vs-space-overview {
  max-width: 880px;
  margin: 0 auto;
  padding: 36px 28px;
}

.vs-space-overview__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 18px;
  margin-bottom: 22px;
  border-bottom: 1px solid $color-border-subtle;

  h1 {
    margin: 0;
    font-size: 26px;
    font-weight: 700;
    color: $color-text-primary;
  }

  p {
    margin: 6px 0 0;
    font-size: 13.5px;
    color: $color-text-secondary;
  }
}

.vs-space-overview__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.vs-space-overview__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 14px;
}

.vs-space-overview__card {
  cursor: pointer;
}

.vs-space-overview__card-row {
  display: flex;
  align-items: center;
  gap: 12px;
  color: $color-text-primary;

  h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
  }

  span {
    font-size: 12px;
    color: $color-text-muted;
  }
}
</style>
