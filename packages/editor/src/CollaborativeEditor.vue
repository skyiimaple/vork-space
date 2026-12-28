<script setup lang="ts">
import { computed, onBeforeUnmount, provide, ref, shallowRef, watch } from 'vue';
import { BubbleMenu, Editor, EditorContent } from '@tiptap/vue-3';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import Placeholder from '@tiptap/extension-placeholder';
import Link from '@tiptap/extension-link';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import { SpaceYDocSession } from '@vork-stack/space-crdt';
import EditorBubbleMenu from './EditorBubbleMenu.vue';
import SlashCommandMenu from './SlashCommandMenu.vue';
import TableToolbar from './TableToolbar.vue';
import { VorkContainerExtension } from './extensions/vork-container-extension';
import {
  SPACE_PLUGINS_KEY,
  VorkPluginExtension,
  type IEditorSpacePlugin,
} from './extensions/vork-plugin-extension';
import { SpaceImageExtension } from './extensions/space-image-extension';
import { VorkWidgetExtension } from './extensions/vork-widget-extension';

export interface ICollaborationUserInfo {
  name: string;
  color: string;
}

export type EditorImageUploader = (file: File) => Promise<{ url: string; alt?: string } | null>;

export interface ICollaborativeEditorProps {
  documentId: string;
  initialUpdates?: readonly string[];
  initialAwarenessFrames?: readonly string[];
  user?: ICollaborationUserInfo;
  placeholder?: string;
  readonly?: boolean;
  plugins?: readonly IEditorSpacePlugin[];
  uploadImage?: EditorImageUploader;
}

const props = withDefaults(defineProps<ICollaborativeEditorProps>(), {
  initialUpdates: () => [],
  initialAwarenessFrames: () => [],
  user: () => ({ name: '协作者', color: '#f97316' }),
  placeholder: '输入正文，或键入 / 插入表格、标题、待办、插件与 Vork UI 组件…',
  readonly: false,
  plugins: () => [],
});

provide(
  SPACE_PLUGINS_KEY,
  computed(() => props.plugins),
);

const emit = defineEmits<{
  'local-update': [
    payload: { documentId: string; updateBase64: string; contentJson: Record<string, unknown> },
  ];
  'local-awareness-update': [payload: { documentId: string; updateBase64: string }];
  'create-subpage': [];
}>();

const editor = shallowRef<Editor | null>(null);
const sessionRef = shallowRef<SpaceYDocSession | null>(null);
const slashMenuRef = ref<InstanceType<typeof SlashCommandMenu> | null>(null);
const slashOpen = ref(false);
const slashQuery = ref('');
const slashPos = ref({ top: 0, left: 0 });
const tableToolbarOpen = ref(false);
const tableToolbarPos = ref({ top: 0, left: 0 });

let unsubscribeLocal: (() => void) | null = null;
let unsubscribeAwareness: (() => void) | null = null;
let awarenessThrottleTimer: ReturnType<typeof setTimeout> | null = null;
let pendingAwarenessFrame: string | null = null;

function flushAwarenessFrame(docId: string): void {
  if (!pendingAwarenessFrame) return;
  const frame = pendingAwarenessFrame;
  pendingAwarenessFrame = null;
  emit('local-awareness-update', { documentId: docId, updateBase64: frame });
}

function destroyEditor(): void {
  if (awarenessThrottleTimer) {
    clearTimeout(awarenessThrottleTimer);
    awarenessThrottleTimer = null;
  }
  pendingAwarenessFrame = null;
  if (unsubscribeLocal) {
    unsubscribeLocal();
    unsubscribeLocal = null;
  }
  if (unsubscribeAwareness) {
    unsubscribeAwareness();
    unsubscribeAwareness = null;
  }
  tableToolbarOpen.value = false;
  slashOpen.value = false;
  editor.value?.destroy();
  editor.value = null;
  sessionRef.value?.destroy();
  sessionRef.value = null;
}

function updateSlashMenuState(ed: Pick<Editor, 'state' | 'view'>): void {
  const { $from, empty } = ed.state.selection;
  if (!empty) {
    slashOpen.value = false;
    return;
  }
  const textBefore = $from.parent.textContent.slice(0, $from.parentOffset);
  // 允许行首或任意非 URL 字符（排除 : 与 /）后直接键入 / 触发命令菜单
  const match = /(?:^|[^:/])\/([a-zA-Z0-9\u4e00-\u9fa5_-]*)$/.exec(textBefore);
  if (!match) {
    slashOpen.value = false;
    slashQuery.value = '';
    return;
  }
  slashQuery.value = match[1] ?? '';
  const coords = ed.view.coordsAtPos($from.pos);
  const menuHeight = 368;
  const menuWidth = 312;
  const preferBelow = coords.bottom + 8 + menuHeight <= window.innerHeight;
  slashPos.value = {
    top: preferBelow ? coords.bottom + 8 : Math.max(12, coords.top - menuHeight - 8),
    left: Math.max(12, Math.min(coords.left, window.innerWidth - menuWidth)),
  };
  slashOpen.value = true;
}

function updateTableToolbarState(ed: Editor): void {
  if (!ed.isEditable || !ed.isActive('table')) {
    tableToolbarOpen.value = false;
    return;
  }
  const { $from } = ed.state.selection;
  const domAtPos = ed.view.domAtPos($from.pos);
  const baseNode =
    domAtPos.node instanceof HTMLElement ? domAtPos.node : domAtPos.node.parentElement;
  const tableEl = baseNode?.closest('table');
  if (!tableEl) {
    tableToolbarOpen.value = false;
    return;
  }
  const rect = tableEl.getBoundingClientRect();
  tableToolbarPos.value = {
    top: Math.max(12, rect.top - 42),
    left: Math.max(12, Math.min(rect.left, window.innerWidth - 520)),
  };
  tableToolbarOpen.value = true;
}

function initEditor(): void {
  destroyEditor();
  const docId = props.documentId;
  const session = new SpaceYDocSession(docId);
  if (props.initialUpdates.length > 0) {
    session.hydrateUpdates(props.initialUpdates);
  }
  if (props.initialAwarenessFrames.length > 0) {
    for (const frame of props.initialAwarenessFrames) {
      session.applyRemoteAwarenessUpdate(frame);
    }
  }
  sessionRef.value = session;

  const instance = new Editor({
    editable: !props.readonly,
    extensions: [
      StarterKit.configure({
        history: false,
      }),
      Collaboration.configure({
        document: session.doc,
      }),
      CollaborationCursor.configure({
        provider: {
          awareness: session.awareness,
        },
        user: {
          name: props.user.name,
          color: props.user.color,
        },
      }),
      Placeholder.configure({
        placeholder: props.placeholder,
      }),
      Link.configure({
        openOnClick: false,
        autolink: true,
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      Table.configure({
        resizable: true,
      }),
      TableRow,
      TableHeader,
      TableCell,
      SpaceImageExtension,
      VorkWidgetExtension,
      VorkContainerExtension,
      VorkPluginExtension,
    ],
    editorProps: {
      attributes: {
        class: 'vs-prosemirror',
      },
      handleKeyDown: (_view, event) => {
        if (slashOpen.value && slashMenuRef.value?.handleKeyNavigation(event.key)) {
          event.preventDefault();
          return true;
        }
        return false;
      },
      handlePaste: (_view, event) => {
        if (props.readonly || !props.uploadImage) return false;
        const files = Array.from(event.clipboardData?.files ?? []).filter((file) =>
          file.type.startsWith('image/'),
        );
        if (files.length === 0) return false;
        event.preventDefault();
        void uploadAndInsertImages(instance, files);
        return true;
      },
      handleDrop: (_view, event) => {
        if (props.readonly || !props.uploadImage) return false;
        const files = Array.from(event.dataTransfer?.files ?? []).filter((file) =>
          file.type.startsWith('image/'),
        );
        if (files.length === 0) return false;
        event.preventDefault();
        void uploadAndInsertImages(instance, files);
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      updateSlashMenuState(ed);
      updateTableToolbarState(ed as Editor);
    },
    onSelectionUpdate: ({ editor: ed }) => {
      updateSlashMenuState(ed);
      updateTableToolbarState(ed as Editor);
    },
  });

  unsubscribeLocal = session.onLocalUpdate((updateBase64) => {
    emit('local-update', {
      documentId: docId,
      updateBase64,
      contentJson: instance.getJSON() as Record<string, unknown>,
    });
  });

  unsubscribeAwareness = session.onLocalAwarenessUpdate((updateBase64) => {
    pendingAwarenessFrame = updateBase64;
    if (!awarenessThrottleTimer) {
      awarenessThrottleTimer = setTimeout(() => {
        awarenessThrottleTimer = null;
        flushAwarenessFrame(docId);
      }, 65);
    }
  });

  editor.value = instance;
}

async function uploadAndInsertImages(targetEditor: Editor, files: readonly File[]): Promise<void> {
  const uploader = props.uploadImage;
  if (!uploader) return;
  for (const file of files) {
    try {
      const result = await uploader(file);
      if (result?.url && !targetEditor.isDestroyed) {
        targetEditor
          .chain()
          .focus()
          .setSpaceImage({ src: result.url, alt: result.alt ?? file.name })
          .run();
      }
    } catch {
      // 错误提示由调用方 uploader 自行通过 toast 呈现
    }
  }
}

function applyRemoteUpdates(updatesBase64: readonly string[]): void {
  const session = sessionRef.value;
  if (!session) return;
  for (const update of updatesBase64) {
    session.applyRemoteUpdate(update);
  }
}

function applyRemoteAwarenessUpdate(updateBase64: string): void {
  sessionRef.value?.applyRemoteAwarenessUpdate(updateBase64);
}

watch(
  () => [props.documentId, props.initialUpdates] as const,
  () => {
    initEditor();
  },
  { immediate: true },
);

watch(
  () => [props.user.name, props.user.color] as const,
  ([name, color]) => {
    if (editor.value) {
      editor.value.commands.updateUser({ name, color });
    }
  },
);

watch(
  () => props.readonly,
  (isReadonly) => {
    editor.value?.setEditable(!isReadonly);
    if (isReadonly) {
      tableToolbarOpen.value = false;
      slashOpen.value = false;
    }
  },
);

onBeforeUnmount(() => {
  destroyEditor();
});

defineExpose({ applyRemoteUpdates, applyRemoteAwarenessUpdate, editor });
</script>

<template>
  <div class="vs-collab-editor">
    <bubble-menu v-if="editor" :editor="editor" :tippy-options="{ duration: 120 }">
      <editor-bubble-menu :editor="editor" />
    </bubble-menu>

    <editor-content :editor="editor ?? undefined" class="vs-collab-editor__body" />

    <table-toolbar
      :editor="editor"
      :open="tableToolbarOpen && !slashOpen"
      :position="tableToolbarPos"
    />

    <slash-command-menu
      ref="slashMenuRef"
      :editor="editor"
      :open="slashOpen"
      :query="slashQuery"
      :position="slashPos"
      :plugins="plugins"
      @close="slashOpen = false"
      @create-subpage="emit('create-subpage')"
    />
  </div>
</template>

<style scoped>
.vs-collab-editor {
  position: relative;
  width: 100%;
  overflow: visible;
}

.vs-collab-editor__body {
  overflow: visible;
}

.vs-collab-editor__body :deep(.vs-prosemirror) {
  min-height: 420px;
  padding-top: 24px;
  outline: none;
  overflow: visible;
  font-family: var(--vk-font-sans);
  font-size: 15px;
  line-height: 1.75;
  color: var(--vk-text-primary);
}

.vs-collab-editor__body :deep(.vs-prosemirror p) {
  margin: 0 0 8px;
}

.vs-collab-editor__body :deep(.vs-prosemirror p.is-editor-empty:first-child::before) {
  content: attr(data-placeholder);
  float: left;
  color: var(--vk-text-muted);
  pointer-events: none;
  height: 0;
}

.vs-collab-editor__body :deep(.vs-prosemirror h1) {
  font-size: 26px;
  font-weight: 700;
  margin: 20px 0 10px;
  line-height: 1.3;
}

.vs-collab-editor__body :deep(.vs-prosemirror h2) {
  font-size: 20px;
  font-weight: 600;
  margin: 18px 0 8px;
  line-height: 1.35;
}

.vs-collab-editor__body :deep(.vs-prosemirror h3) {
  font-size: 16px;
  font-weight: 600;
  margin: 14px 0 6px;
}

.vs-collab-editor__body :deep(.vs-prosemirror ul),
.vs-collab-editor__body :deep(.vs-prosemirror ol) {
  padding-left: 22px;
  margin: 6px 0 10px;
}

.vs-collab-editor__body :deep(.vs-prosemirror li) {
  margin: 3px 0;
}

.vs-collab-editor__body :deep(.vs-prosemirror li > p) {
  margin: 0;
}

.vs-collab-editor__body :deep(.vs-prosemirror blockquote) {
  margin: 12px 0;
  padding: 6px 14px;
  border-left: 3px solid var(--vk-accent);
  background: var(--vk-bg-elevated);
  border-radius: 0 var(--vk-radius-sm) var(--vk-radius-sm) 0;
  color: var(--vk-text-secondary);
}

.vs-collab-editor__body :deep(.vs-prosemirror blockquote p:last-child) {
  margin-bottom: 0;
}

.vs-collab-editor__body :deep(.vs-prosemirror pre) {
  margin: 12px 0;
  padding: 12px 14px;
  border-radius: var(--vk-radius-md);
  border: 1px solid var(--vk-border);
  background: var(--vk-bg-code);
  font-family: var(--vk-font-mono);
  font-size: 13px;
  overflow-x: auto;
}

.vs-collab-editor__body :deep(.vs-prosemirror code) {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--vk-bg-elevated);
  font-family: var(--vk-font-mono);
  font-size: 0.9em;
}

.vs-collab-editor__body :deep(.vs-prosemirror pre code) {
  padding: 0;
  background: transparent;
}

/* 待办清单：复选框与文本同行居中对齐 */
.vs-collab-editor__body :deep(.vs-prosemirror ul[data-type='taskList']) {
  list-style: none;
  padding-left: 2px;
  margin: 6px 0 10px;
}

.vs-collab-editor__body :deep(.vs-prosemirror ul[data-type='taskList'] li) {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 4px 0;
}

.vs-collab-editor__body :deep(.vs-prosemirror ul[data-type='taskList'] li > label) {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  height: 1.75em;
  user-select: none;
  cursor: pointer;
}

.vs-collab-editor__body
  :deep(.vs-prosemirror ul[data-type='taskList'] li > label input[type='checkbox']) {
  margin: 0;
  width: 15px;
  height: 15px;
  accent-color: var(--vk-accent);
  cursor: pointer;
}

.vs-collab-editor__body :deep(.vs-prosemirror ul[data-type='taskList'] li > div) {
  flex: 1 1 auto;
  min-width: 0;
}

.vs-collab-editor__body :deep(.vs-prosemirror ul[data-type='taskList'] li > div > p) {
  margin: 0;
}

.vs-collab-editor__body
  :deep(.vs-prosemirror ul[data-type='taskList'] li[data-checked='true'] > div) {
  color: var(--vk-text-muted);
  text-decoration: line-through;
}

.vs-collab-editor__body :deep(.vs-prosemirror hr) {
  border: none;
  border-top: 1px solid var(--vk-border);
  margin: 14px 0;
}

.vs-collab-editor__body :deep(.vs-prosemirror img.vs-editor-image) {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 12px 0;
  border-radius: var(--vk-radius-md);
  border: 1px solid var(--vk-border);
  background: var(--vk-bg-elevated);
}

.vs-collab-editor__body :deep(.vs-prosemirror img.vs-editor-image.ProseMirror-selectednode) {
  outline: 2px solid var(--vk-accent);
  outline-offset: 2px;
}

/* 原生协同表格样式（支持列宽拖拽与多选单元格高亮） */
.vs-collab-editor__body :deep(.vs-prosemirror .tableWrapper) {
  overflow-x: auto;
  margin: 14px 0;
}

.vs-collab-editor__body :deep(.vs-prosemirror table) {
  border-collapse: collapse;
  table-layout: fixed;
  width: 100%;
  margin: 0;
  overflow: hidden;
  border-radius: var(--vk-radius-sm);
}

.vs-collab-editor__body :deep(.vs-prosemirror td),
.vs-collab-editor__body :deep(.vs-prosemirror th) {
  min-width: 72px;
  border: 1px solid var(--vk-border);
  padding: 8px 10px;
  vertical-align: top;
  box-sizing: border-box;
  position: relative;
}

.vs-collab-editor__body :deep(.vs-prosemirror th) {
  font-weight: 600;
  text-align: left;
  background: var(--vk-bg-elevated);
  color: var(--vk-text-primary);
}

.vs-collab-editor__body :deep(.vs-prosemirror td > p),
.vs-collab-editor__body :deep(.vs-prosemirror th > p) {
  margin: 0;
}

.vs-collab-editor__body :deep(.vs-prosemirror .selectedCell::after) {
  z-index: 2;
  position: absolute;
  content: '';
  inset: 0;
  background: color-mix(in srgb, var(--vk-accent) 14%, transparent);
  pointer-events: none;
}

.vs-collab-editor__body :deep(.vs-prosemirror .column-resize-handle) {
  position: absolute;
  right: -2px;
  top: 0;
  bottom: -2px;
  width: 4px;
  background-color: var(--vk-accent);
  pointer-events: none;
}

/* 多人协同远端光标与用户姓名标签 */
.vs-collab-editor__body :deep(.collaboration-cursor__caret) {
  position: relative;
  margin-left: -1px;
  margin-right: -1px;
  border-left: 2px solid;
  border-right: 0;
  word-break: normal;
  pointer-events: none;
}

.vs-collab-editor__body :deep(.collaboration-cursor__label) {
  position: absolute;
  top: -1.38em;
  left: -2px;
  z-index: 10;
  font-family: var(--vk-font-sans);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.25;
  font-style: normal;
  color: #ffffff;
  padding: 2px 6px;
  border-radius: 4px 4px 4px 0;
  white-space: nowrap;
  user-select: none;
  pointer-events: none;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.16);
}
</style>
