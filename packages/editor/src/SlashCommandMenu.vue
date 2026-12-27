<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Editor } from '@tiptap/vue-3';
import { VIcon } from 'vork-ui';

export interface ISlashCommandItem {
  key: string;
  label: string;
  description: string;
  icon: string;
  keywords: string[];
  action: (editor: Editor) => void;
}

export interface ISlashCommandMenuProps {
  editor: Editor | null;
  open: boolean;
  query: string;
  position: { top: number; left: number };
}

const props = defineProps<ISlashCommandMenuProps>();

const emit = defineEmits<{
  close: [];
  'create-subpage': [];
}>();

const selectedIndex = ref(0);

const commands = computed<ISlashCommandItem[]>(() => [
  {
    key: 'h1',
    label: '一级标题',
    description: '大号章节标题',
    icon: 'heading',
    keywords: ['h1', 'heading', 'biaoti', '标题'],
    action: (ed) => ed.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    key: 'h2',
    label: '二级标题',
    description: '中号小节标题',
    icon: 'heading',
    keywords: ['h2', 'heading', '标题'],
    action: (ed) => ed.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    key: 'todo',
    label: '待办清单',
    description: '可勾选的任务列表',
    icon: 'check-square',
    keywords: ['todo', 'task', 'check', '待办'],
    action: (ed) => ed.chain().focus().toggleTaskList().run(),
  },
  {
    key: 'bullet',
    label: '无序列表',
    description: '项目符号列表',
    icon: 'list',
    keywords: ['ul', 'bullet', 'list', '列表'],
    action: (ed) => ed.chain().focus().toggleBulletList().run(),
  },
  {
    key: 'ordered',
    label: '有序列表',
    description: '编号步骤列表',
    icon: 'list-ordered',
    keywords: ['ol', 'ordered', 'number', '有序'],
    action: (ed) => ed.chain().focus().toggleOrderedList().run(),
  },
  {
    key: 'code',
    label: '代码块',
    description: '等宽字体代码片段',
    icon: 'code',
    keywords: ['code', 'pre', '代码'],
    action: (ed) => ed.chain().focus().toggleCodeBlock().run(),
  },
  {
    key: 'quote',
    label: '引用块',
    description: '强调说明或摘录',
    icon: 'quote',
    keywords: ['quote', 'blockquote', '引用'],
    action: (ed) => ed.chain().focus().toggleBlockquote().run(),
  },
  {
    key: 'divider',
    label: '分割线',
    description: '视觉分隔水平线',
    icon: 'minus',
    keywords: ['hr', 'divider', 'line', '分割'],
    action: (ed) => ed.chain().focus().setHorizontalRule().run(),
  },
  {
    key: 'subpage',
    label: '新建子页面',
    description: '在当前文档下创建子文档节点',
    icon: 'file-plus',
    keywords: ['page', 'subpage', 'doc', '子页面'],
    action: () => emit('create-subpage'),
  },
]);

const filtered = computed<ISlashCommandItem[]>(() => {
  const q = props.query.trim().toLowerCase();
  if (!q) return commands.value;
  return commands.value.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.keywords.some((kw) => kw.includes(q)),
  );
});

watch(filtered, () => {
  selectedIndex.value = 0;
});

function executeItem(item: ISlashCommandItem): void {
  if (!props.editor) return;
  const { from } = props.editor.state.selection;
  const deleteLen = props.query.length + 1;
  props.editor
    .chain()
    .focus()
    .deleteRange({ from: Math.max(0, from - deleteLen), to: from })
    .run();
  item.action(props.editor);
  emit('close');
}

function handleKeyNavigation(key: string): boolean {
  if (!props.open || filtered.value.length === 0) return false;
  if (key === 'ArrowDown') {
    selectedIndex.value = (selectedIndex.value + 1) % filtered.value.length;
    return true;
  }
  if (key === 'ArrowUp') {
    selectedIndex.value =
      (selectedIndex.value - 1 + filtered.value.length) % filtered.value.length;
    return true;
  }
  if (key === 'Enter') {
    const target = filtered.value[selectedIndex.value];
    if (target) executeItem(target);
    return true;
  }
  if (key === 'Escape') {
    emit('close');
    return true;
  }
  return false;
}

defineExpose({ handleKeyNavigation });
</script>

<template>
  <teleport to="body">
    <div
      v-if="open"
      class="vs-slash-menu"
      :style="{ top: `${position.top}px`, left: `${position.left}px` }"
      role="listbox"
      aria-label="插入块菜单"
    >
      <div class="vs-slash-menu__head">插入内容块</div>
      <div v-if="filtered.length === 0" class="vs-slash-menu__empty">无匹配命令</div>
      <button
        v-for="(item, idx) in filtered"
        :key="item.key"
        type="button"
        role="option"
        class="vs-slash-menu__item"
        :class="{ 'vs-slash-menu__item--active': idx === selectedIndex }"
        :aria-selected="idx === selectedIndex"
        @mousedown.prevent="executeItem(item)"
        @mouseenter="selectedIndex = idx"
      >
        <span class="vs-slash-menu__icon">
          <v-icon :name="item.icon" :size="15" />
        </span>
        <span class="vs-slash-menu__text">
          <span class="vs-slash-menu__label">{{ item.label }}</span>
          <span class="vs-slash-menu__desc">{{ item.description }}</span>
        </span>
      </button>
    </div>
  </teleport>
</template>

<style scoped>
.vs-slash-menu {
  position: fixed;
  z-index: var(--vk-z-dropdown);
  width: 264px;
  max-height: 320px;
  overflow-y: auto;
  padding: 6px;
  border-radius: var(--vk-radius-lg);
  border: 1px solid var(--vk-border);
  background: var(--vk-bg-surface);
  box-shadow: var(--vk-shadow-lg);
}

.vs-slash-menu__head {
  padding: 4px 8px 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--vk-text-muted);
}

.vs-slash-menu__empty {
  padding: 12px 8px;
  font-size: 12px;
  color: var(--vk-text-muted);
  text-align: center;
}

.vs-slash-menu__item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 8px;
  border: none;
  border-radius: var(--vk-radius-md);
  background: transparent;
  color: var(--vk-text-primary);
  text-align: left;
  cursor: pointer;
}

.vs-slash-menu__item--active,
.vs-slash-menu__item:hover {
  background: var(--vk-bg-elevated);
}

.vs-slash-menu__icon {
  width: 28px;
  height: 28px;
  border-radius: var(--vk-radius-sm);
  border: 1px solid var(--vk-border-subtle);
  background: var(--vk-bg-canvas);
  color: var(--vk-text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.vs-slash-menu__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.vs-slash-menu__label {
  font-size: 13px;
  font-weight: 500;
  color: var(--vk-text-primary);
}

.vs-slash-menu__desc {
  font-size: 11.5px;
  color: var(--vk-text-muted);
}
</style>
