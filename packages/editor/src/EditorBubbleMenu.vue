<script setup lang="ts">
import type { Editor } from '@tiptap/vue-3';
import { VIcon } from 'vork-ui';

export interface IEditorBubbleMenuProps {
  editor: Editor | null;
}

const props = defineProps<IEditorBubbleMenuProps>();

interface IFormatAction {
  key: string;
  label: string;
  icon: string;
  isActive: () => boolean;
  run: () => void;
}

const actions: IFormatAction[] = [
  {
    key: 'bold',
    label: '加粗',
    icon: 'bold',
    isActive: () => Boolean(props.editor?.isActive('bold')),
    run: () => props.editor?.chain().focus().toggleBold().run(),
  },
  {
    key: 'italic',
    label: '斜体',
    icon: 'italic',
    isActive: () => Boolean(props.editor?.isActive('italic')),
    run: () => props.editor?.chain().focus().toggleItalic().run(),
  },
  {
    key: 'strike',
    label: '删除线',
    icon: 'strikethrough',
    isActive: () => Boolean(props.editor?.isActive('strike')),
    run: () => props.editor?.chain().focus().toggleStrike().run(),
  },
  {
    key: 'code',
    label: '行内代码',
    icon: 'code',
    isActive: () => Boolean(props.editor?.isActive('code')),
    run: () => props.editor?.chain().focus().toggleCode().run(),
  },
  {
    key: 'h2',
    label: '二级标题',
    icon: 'heading',
    isActive: () => Boolean(props.editor?.isActive('heading', { level: 2 })),
    run: () => props.editor?.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    key: 'quote',
    label: '引用',
    icon: 'quote',
    isActive: () => Boolean(props.editor?.isActive('blockquote')),
    run: () => props.editor?.chain().focus().toggleBlockquote().run(),
  },
];
</script>

<template>
  <div v-if="editor" class="vs-bubble-menu" role="toolbar" aria-label="文本格式工具栏">
    <button
      v-for="action in actions"
      :key="action.key"
      type="button"
      class="vs-bubble-menu__btn"
      :class="{ 'vs-bubble-menu__btn--active': action.isActive() }"
      :title="action.label"
      :aria-label="action.label"
      @mousedown.prevent="action.run()"
    >
      <v-icon :name="action.icon" :size="14" />
    </button>
  </div>
</template>

<style scoped>
.vs-bubble-menu {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border-radius: var(--vk-radius-md);
  border: 1px solid var(--vk-border);
  background: var(--vk-bg-surface);
  box-shadow: var(--vk-shadow-md);
}

.vs-bubble-menu__btn {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: var(--vk-radius-sm);
  background: transparent;
  color: var(--vk-text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition:
    background-color 0.12s ease,
    color 0.12s ease;
}

.vs-bubble-menu__btn:hover {
  background: var(--vk-bg-hover);
  color: var(--vk-text-primary);
}

.vs-bubble-menu__btn--active {
  background: var(--vk-accent-soft);
  color: var(--vk-accent);
}
</style>
