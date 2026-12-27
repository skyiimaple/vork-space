<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { BubbleMenu, Editor, EditorContent } from '@tiptap/vue-3';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import Placeholder from '@tiptap/extension-placeholder';
import Link from '@tiptap/extension-link';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { SpaceYDocSession } from '@vork-stack/space-crdt';
import EditorBubbleMenu from './EditorBubbleMenu.vue';
import SlashCommandMenu from './SlashCommandMenu.vue';

export interface ICollaborationUserInfo {
  name: string;
  color: string;
}

export interface ICollaborativeEditorProps {
  documentId: string;
  initialUpdates?: readonly string[];
  initialAwarenessFrames?: readonly string[];
  user?: ICollaborationUserInfo;
  placeholder?: string;
  readonly?: boolean;
}

const props = withDefaults(defineProps<ICollaborativeEditorProps>(), {
  initialUpdates: () => [],
  initialAwarenessFrames: () => [],
  user: () => ({ name: '协作者', color: '#f97316' }),
  placeholder: '输入正文，或键入 / 插入标题、待办与代码块…',
  readonly: false,
});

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
  const match = /(?:^|\s)\/([a-zA-Z0-9\u4e00-\u9fa5]*)$/.exec(textBefore);
  if (!match) {
    slashOpen.value = false;
    slashQuery.value = '';
    return;
  }
  slashQuery.value = match[1] ?? '';
  const coords = ed.view.coordsAtPos($from.pos);
  slashPos.value = {
    top: Math.min(coords.bottom + 8, window.innerHeight - 330),
    left: Math.min(coords.left, window.innerWidth - 280),
  };
  slashOpen.value = true;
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
    },
    onUpdate: ({ editor: ed }) => {
      updateSlashMenuState(ed);
    },
    onSelectionUpdate: ({ editor: ed }) => {
      updateSlashMenuState(ed);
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

    <slash-command-menu
      ref="slashMenuRef"
      :editor="editor"
      :open="slashOpen"
      :query="slashQuery"
      :position="slashPos"
      @close="slashOpen = false"
      @create-subpage="emit('create-subpage')"
    />
  </div>
</template>

<style scoped>
.vs-collab-editor {
  position: relative;
  width: 100%;
}

.vs-collab-editor__body :deep(.vs-prosemirror) {
  min-height: 420px;
  outline: none;
  font-family: var(--vk-font-sans);
  font-size: 15px;
  line-height: 1.75;
  color: var(--vk-text-primary);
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

.vs-collab-editor__body :deep(.vs-prosemirror blockquote) {
  margin: 12px 0;
  padding: 4px 14px;
  border-left: 3px solid var(--vk-accent);
  background: var(--vk-bg-elevated);
  border-radius: 0 var(--vk-radius-sm) var(--vk-radius-sm) 0;
  color: var(--vk-text-secondary);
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

.vs-collab-editor__body :deep(.vs-prosemirror ul[data-type='taskList']) {
  list-style: none;
  padding-left: 0;
}

.vs-collab-editor__body :deep(.vs-prosemirror ul[data-type='taskList'] li) {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.vs-collab-editor__body :deep(.vs-prosemirror hr) {
  border: none;
  border-top: 1px solid var(--vk-border);
  margin: 18px 0;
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
  top: -1.45em;
  left: -2px;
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
