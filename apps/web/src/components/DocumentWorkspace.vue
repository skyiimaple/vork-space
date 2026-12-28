<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import {
  VBadge,
  VButton,
  VDropdown,
  VIcon,
  VSkeleton,
  useToast,
  type VDropdownItem,
} from 'vork-ui';
import {
  CollaborativeEditor,
  downloadTextFile,
  exportDocumentToHtml,
  exportDocumentToMarkdown,
  printHtmlDocument,
  sanitizeExportFilename,
} from '@vork-stack/space-editor';
import type { INodeRecord } from '@vork-stack/space-core';
import { uploadSpaceImage } from '@/api/space-assets';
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
const toast = useToast();
const editorRef = ref<InstanceType<typeof CollaborativeEditor> | null>(null);

const exportMenuItems: readonly VDropdownItem[] = [
  { key: 'markdown', label: '导出 Markdown (.md)', icon: 'file-text' },
  { key: 'html', label: '导出独立 HTML (.html)', icon: 'code' },
  { key: 'pdf', label: '打印 / 导出 PDF', icon: 'printer' },
  { key: 'sep', separator: true },
  { key: 'copy-md', label: '复制为 Markdown（适配飞书/公众号）', icon: 'copy' },
];
const titleDraft = ref(props.node.title);
const initialUpdates = ref<string[]>([]);
const initialAwarenessFrames = ref<string[]>([]);
const loadingDoc = ref(false);

const editorUser = computed(() => ({
  name: auth.user?.displayName || auth.user?.username || '本地协作者',
  color: workspaceStore.currentUserColor,
}));

const activePeerCount = computed<number>(() => {
  const selfUserId = auth.user?.id;
  const peerUserIds = new Set<number>();
  for (const p of workspaceStore.presence) {
    if (
      p.activeNodeId === props.node.id &&
      p.clientId !== workspaceStore.engine.clientId &&
      (selfUserId === undefined || p.userId !== selfUserId)
    ) {
      peerUserIds.add(p.userId);
    }
  }
  return peerUserIds.size;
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

async function handleUploadImage(file: File): Promise<{ url: string; alt?: string } | null> {
  if (workspaceStore.isReadonly) {
    toast.warning('当前文档为只读状态，无法插入图片');
    return null;
  }
  if (!auth.token || auth.offlineMode) {
    toast.warning('离线演示模式下无法上传图片，请先登录工作区');
    return null;
  }
  const workspaceId = workspaceStore.activeWorkspaceId;
  if (!workspaceId) {
    toast.error('未选中工作区，无法上传图片');
    return null;
  }
  try {
    const uploaded = await uploadSpaceImage({
      workspaceId,
      documentId: props.node.id,
      file,
      token: auth.token,
    });
    return { url: uploaded.url, alt: uploaded.originalName || file.name };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '图片上传失败';
    toast.error(msg);
    return null;
  }
}

async function handleExportAction(key: string): Promise<void> {
  const editorInstance = editorRef.value?.editor;
  if (!editorInstance) {
    toast.warning('文档正在加载，请稍后再试');
    return;
  }
  const title = titleDraft.value.trim() || props.node.title || '未命名文档';
  const exportOptions = {
    title,
    updatedAt: updatedLabel.value,
    contentJson: editorInstance.getJSON() as Record<string, unknown>,
    plugins: workspaceStore.plugins,
  };

  if (key === 'markdown') {
    const markdown = exportDocumentToMarkdown(exportOptions);
    downloadTextFile(sanitizeExportFilename(title, '.md'), markdown, 'text/markdown');
    toast.success('已导出 Markdown 文件');
    return;
  }
  if (key === 'html') {
    const html = exportDocumentToHtml(exportOptions);
    downloadTextFile(sanitizeExportFilename(title, '.html'), html, 'text/html');
    toast.success('已导出独立 HTML 文件');
    return;
  }
  if (key === 'pdf') {
    const html = exportDocumentToHtml(exportOptions);
    printHtmlDocument(html);
    return;
  }
  if (key === 'copy-md') {
    const markdown = exportDocumentToMarkdown(exportOptions);
    try {
      await navigator.clipboard.writeText(markdown);
      toast.success('已复制 Markdown，可直接粘贴或导入飞书');
    } catch {
      toast.error('复制失败，请检查浏览器剪贴板权限');
    }
  }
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
        :readonly="workspaceStore.isReadonly"
        @blur="handleTitleCommit"
        @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
      />

      <div class="vs-doc__meta">
        <v-badge v-if="workspaceStore.isReadonly" tone="warning" dot>仅浏览（只读）</v-badge>
        <v-badge v-else tone="default">CRDT 实时协同</v-badge>
        <v-badge v-if="activePeerCount > 0" tone="accent" dot>
          另有 {{ activePeerCount }} 人正在编辑
        </v-badge>
        <span v-if="updatedLabel" class="vs-doc__time">更新于 {{ updatedLabel }}</span>
        <v-button
          v-if="workspaceStore.canEdit"
          variant="ghost"
          size="sm"
          icon="file-plus"
          @click="emit('create-subpage', node.id)"
        >
          添加子页面
        </v-button>
        <v-dropdown :items="exportMenuItems" @select="handleExportAction">
          <template #trigger>
            <v-button variant="ghost" size="sm" icon="download" :disabled="loadingDoc">
              导出
            </v-button>
          </template>
        </v-dropdown>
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
        :readonly="workspaceStore.isReadonly"
        :plugins="workspaceStore.plugins"
        :upload-image="handleUploadImage"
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
  margin-bottom: 10px;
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
