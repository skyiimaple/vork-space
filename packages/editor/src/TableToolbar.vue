<script setup lang="ts">
import type { Editor } from '@tiptap/vue-3';
import { VIcon } from 'vork-ui';

export interface ITableToolbarProps {
  editor: Editor | null;
  open: boolean;
  position: { top: number; left: number };
}

const props = defineProps<ITableToolbarProps>();

interface ITableAction {
  key: string;
  label: string;
  icon: string;
  danger?: boolean;
  run: () => void;
}

const actions: ITableAction[] = [
  {
    key: 'row-before',
    label: '上方插行',
    icon: 'arrow-up',
    run: () => props.editor?.chain().focus().addRowBefore().run(),
  },
  {
    key: 'row-after',
    label: '下方插行',
    icon: 'arrow-down',
    run: () => props.editor?.chain().focus().addRowAfter().run(),
  },
  {
    key: 'row-del',
    label: '删除当前行',
    icon: 'minus',
    run: () => props.editor?.chain().focus().deleteRow().run(),
  },
  {
    key: 'col-before',
    label: '左侧插列',
    icon: 'arrow-left',
    run: () => props.editor?.chain().focus().addColumnBefore().run(),
  },
  {
    key: 'col-after',
    label: '右侧插列',
    icon: 'arrow-right',
    run: () => props.editor?.chain().focus().addColumnAfter().run(),
  },
  {
    key: 'col-del',
    label: '删除当前列',
    icon: 'columns',
    run: () => props.editor?.chain().focus().deleteColumn().run(),
  },
  {
    key: 'header-row',
    label: '切换表头行',
    icon: 'heading',
    run: () => props.editor?.chain().focus().toggleHeaderRow().run(),
  },
  {
    key: 'merge',
    label: '合并/拆分单元格',
    icon: 'grid',
    run: () => props.editor?.chain().focus().mergeOrSplit().run(),
  },
  {
    key: 'del-table',
    label: '删除表格',
    icon: 'trash-2',
    danger: true,
    run: () => props.editor?.chain().focus().deleteTable().run(),
  },
];
</script>

<template>
  <teleport to="body">
    <div
      v-if="open && editor"
      class="vs-table-toolbar"
      :style="{ top: `${position.top}px`, left: `${position.left}px` }"
      role="toolbar"
      aria-label="表格操作工具栏"
    >
      <button
        v-for="act in actions"
        :key="act.key"
        type="button"
        class="vs-table-toolbar__btn"
        :class="{ 'vs-table-toolbar__btn--danger': act.danger }"
        :title="act.label"
        :aria-label="act.label"
        @mousedown.prevent="act.run()"
      >
        <v-icon :name="act.icon" :size="13" />
        <span class="vs-table-toolbar__label">{{ act.label }}</span>
      </button>
    </div>
  </teleport>
</template>

<style scoped>
.vs-table-toolbar {
  position: fixed;
  z-index: var(--vk-z-dropdown);
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px;
  padding: 4px 6px;
  border-radius: var(--vk-radius-md);
  border: 1px solid var(--vk-border);
  background: var(--vk-bg-surface);
  box-shadow: var(--vk-shadow-md);
}

.vs-table-toolbar__btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 7px;
  border: none;
  border-radius: var(--vk-radius-sm);
  background: transparent;
  color: var(--vk-text-secondary);
  font-size: 11.5px;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color 0.12s ease,
    color 0.12s ease;
}

.vs-table-toolbar__btn:hover {
  background: var(--vk-bg-hover);
  color: var(--vk-text-primary);
}

.vs-table-toolbar__btn--danger:hover {
  background: color-mix(in srgb, var(--vk-danger, #dc2626) 12%, transparent);
  color: var(--vk-danger, #dc2626);
}
</style>
