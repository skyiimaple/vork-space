<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { VBadge, VButton, VIcon, VSkeleton } from 'vork-ui';
import { CollaborativeEditor } from '@vork-stack/space-editor';
import type { INodeRecord } from '@vork-stack/space-core';
import { useAuthStore } from '@/store/auth-store';
import { useWorkspaceStore } from '@/store/workspace-store';

export interface IDocumentWorkspaceProps {
  node: INodeRecord;
}

const props = defineProps<IDocumentWorkspaceProps>();

const emit = defineEmits<{
  'create-subpage': [parentId: string];
}>();

const auth = useAuthStore();
const workspaceStore = useWorkspaceStore();
const editorRef = ref<InstanceType<typeof CollaborativeEditor> | null>(null);
const titleDraft = ref(props.node.title);
const initialUpdates = ref<string[]>([]);
const initialAwarenessFrames = ref<string[]>([]);
const loadingDoc = ref(false);

const editorUser = computed(() => ({
  name: auth.user?.displayName || auth.user?.username || '本地协作者',
  color: workspaceStore.currentUserColor,
}));

const activePeerCount = computed<number>(() => {
  return workspaceStore.presence.filter(
    (p) => p.activeNodeId === props.node.id && p.clientId !== workspaceStore.engine.clientId,
  ).length;
});

const childPages = computed<INodeRecord[]>(() =>
  workspaceStore.nodes.filter((n) => n.parentId === props.node.id && n.type === 'page'),
);

const updatedLabel = computed<string>(() => {
  const date = new Date(props.node.updatedAt);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('zh-CN');
});

async function loadCurrentDocument(docId: string): Promise<void> {
  loadingDoc.value = true;
  try {
    initialUpdates.value = await workspaceStore.engine.loadDocumentUpdates(docId);
    initialAwarenessFrames.value = workspaceStore.engine
      .getCachedYjsFrames(docId)
      .map((frame) => frame.updateBase64);
  } finally {
    loadingDoc.value = false;
  }
}

watch(
  () => props.node.id,
  (id) => {
    titleDraft.value = props.node.title;
    void loadCurrentDocument(id);
  },
  { immediate: true },
);

watch(
  () => props.node.title,
  (nextTitle) => {
    if (nextTitle !== titleDraft.value) {
      titleDraft.value = nextTitle;
    }
  },
);

const stopRemoteUpdates = workspaceStore.engine.onRemoteDocumentUpdates((docId, updates) => {
  if (docId === props.node.id) {
    editorRef.value?.applyRemoteUpdates(updates);
  }
});

const stopRemoteAwareness = workspaceStore.engine.onRemoteYjsAwareness((frame) => {
  if (frame.documentId === props.node.id) {
    editorRef.value?.applyRemoteAwarenessUpdate(frame.updateBase64);
  }
});

onUnmounted(() => {
  stopRemoteUpdates();
  stopRemoteAwareness();
});

function handleTitleCommit(): void {
  const trimmed = titleDraft.value.trim();
  if (trimmed && trimmed !== props.node.title) {
    void workspaceStore.renameNode(props.node.id, trimmed);
  }
}

function handleLocalDocUpdate(payload: {
  documentId: string;
  updateBase64: string;
  contentJson: Record<string, unknown>;
}): void {
  void workspaceStore.engine.recordDocumentUpdate(
    payload.documentId,
    payload.updateBase64,
    payload.contentJson,
  );
}

function handleLocalAwarenessUpdate(payload: { documentId: string; updateBase64: string }): void {
  void workspaceStore.engine.sendYjsAwareness(payload.documentId, payload.updateBase64);
}
</script>

<template>
  <article class="vs-doc">
    <header class="vs-doc__header">
      <input
        v-model="titleDraft"
        type="text"
        class="vs-doc__title-input"
        placeholder="未命名文档"
        aria-label="文档标题"
        @blur="handleTitleCommit"
        @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
      />

      <div class="vs-doc__meta">
        <v-badge tone="default">CRDT 实时协同</v-badge>
        <v-badge v-if="activePeerCount > 0" tone="accent" dot>
          另有 {{ activePeerCount }} 人正在编辑
        </v-badge>
        <span v-if="updatedLabel" class="vs-doc__time">更新于 {{ updatedLabel }}</span>
        <v-button
          variant="ghost"
          size="sm"
          icon="file-plus"
          @click="emit('create-subpage', node.id)"
        >
          添加子页面
        </v-button>
      </div>
    </header>

    <section v-if="childPages.length > 0" class="vs-doc__subpages" aria-label="子页面列表">
      <button
        v-for="child in childPages"
        :key="child.id"
        type="button"
        class="vs-doc__subpage-chip"
        @click="workspaceStore.selectNode(child.id)"
      >
        <v-icon name="file-text" :size="14" />
        <span>{{ child.title || '未命名' }}</span>
      </button>
    </section>

    <section class="vs-doc__editor-wrap">
      <div v-if="loadingDoc" class="vs-doc__loading">
        <v-skeleton height="24px" width="60%" />
        <v-skeleton height="16px" width="90%" />
        <v-skeleton height="16px" width="75%" />
      </div>
      <collaborative-editor
        v-else
        ref="editorRef"
        :document-id="node.id"
        :initial-updates="initialUpdates"
        :initial-awareness-frames="initialAwarenessFrames"
        :user="editorUser"
        @local-update="handleLocalDocUpdate"
        @local-awareness-update="handleLocalAwarenessUpdate"
        @create-subpage="emit('create-subpage', node.id)"
      />
    </section>
  </article>
</template>

<style scoped lang="scss">
@use '@/styles/variables.scss' as *;

.vs-doc {
  max-width: 820px;
  margin: 0 auto;
  padding: 36px 28px 80px;
}

.vs-doc__header {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 18px;
  margin-bottom: 22px;
  border-bottom: 1px solid $color-border-subtle;
}

.vs-doc__title-input {
  width: 100%;
  border: none;
  outline: none;
  background: transparent;
  font-family: var(--vk-font-sans);
  font-size: 32px;
  font-weight: 700;
  line-height: 1.25;
  color: $color-text-primary;

  &::placeholder {
    color: $color-text-muted;
  }
}

.vs-doc__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: $color-text-muted;
}

.vs-doc__subpages {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 20px;
}

.vs-doc__subpage-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: $radius-md;
  border: 1px solid $color-border;
  background: $color-bg-surface;
  color: $color-text-secondary;
  font-size: 12.5px;
  cursor: pointer;

  &:hover {
    border-color: $color-accent;
    color: $color-text-primary;
  }
}

.vs-doc__loading {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 8px;
}
</style>
