<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import type { Editor } from '@tiptap/vue-3';
import { VIcon } from 'vork-ui';
import type { IEditorSpacePlugin } from './extensions/vork-plugin-extension';
import { VORK_WIDGET_REGISTRY } from './vork-widget-registry';

export interface ISlashCommandItem {
  key: string;
  group: string;
  label: string;
  description: string;
  badge?: string;
  icon: string;
  keywords: readonly string[];
  action: (editor: Editor) => void;
}

export interface ISlashCommandGroup {
  name: string;
  items: Array<{ item: ISlashCommandItem; flatIndex: number }>;
}

export interface ISlashCommandMenuProps {
  editor: Editor | null;
  open: boolean;
  query: string;
  position: { top: number; left: number };
  plugins?: readonly IEditorSpacePlugin[];
}

const props = defineProps<ISlashCommandMenuProps>();

const emit = defineEmits<{
  close: [];
  'create-subpage': [];
}>();

const menuRef = ref<HTMLElement | null>(null);
const selectedIndex = ref(0);
const interactionMode = ref<'keyboard' | 'mouse'>('keyboard');
const itemElements = new Map<string, HTMLElement>();
let lastPointerX = -1;
let lastPointerY = -1;

const CATEGORY_GROUP_LABEL: Record<string, string> = {
  display: 'Vork UI · 展示与指标',
  interactive: 'Vork UI · 交互与组件演示',
  navigation: 'Vork UI · 导航组件',
  ai: 'Vork UI · AI 对话与 Agent',
};

const commands = computed<ISlashCommandItem[]>(() => {
  const baseCommands: ISlashCommandItem[] = [
    {
      key: 'table',
      group: '基础内容块',
      label: '表格',
      description: '插入 3×3 可调列宽协同表格',
      badge: '3×3',
      icon: 'table',
      keywords: ['table', 'grid', 'biaoge', '表格', '插入表格'],
      action: (ed) =>
        ed.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    },
    {
      key: 'h1',
      group: '基础内容块',
      label: '一级标题',
      description: '大号章节标题',
      badge: 'H1',
      icon: 'heading',
      keywords: ['h1', 'heading', 'biaoti', '标题'],
      action: (ed) => ed.chain().focus().toggleHeading({ level: 1 }).run(),
    },
    {
      key: 'h2',
      group: '基础内容块',
      label: '二级标题',
      description: '中号小节标题',
      badge: 'H2',
      icon: 'heading',
      keywords: ['h2', 'heading', '标题'],
      action: (ed) => ed.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      key: 'h3',
      group: '基础内容块',
      label: '三级标题',
      description: '小号段落标题',
      badge: 'H3',
      icon: 'heading',
      keywords: ['h3', 'heading', '标题'],
      action: (ed) => ed.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      key: 'todo',
      group: '基础内容块',
      label: '待办清单',
      description: '可勾选的任务列表',
      icon: 'check-square',
      keywords: ['todo', 'task', 'check', '待办'],
      action: (ed) => ed.chain().focus().toggleTaskList().run(),
    },
    {
      key: 'bullet',
      group: '基础内容块',
      label: '无序列表',
      description: '项目符号列表',
      icon: 'list',
      keywords: ['ul', 'bullet', 'list', '列表'],
      action: (ed) => ed.chain().focus().toggleBulletList().run(),
    },
    {
      key: 'ordered',
      group: '基础内容块',
      label: '有序列表',
      description: '编号步骤列表',
      icon: 'list-ordered',
      keywords: ['ol', 'ordered', 'number', '有序'],
      action: (ed) => ed.chain().focus().toggleOrderedList().run(),
    },
    {
      key: 'code',
      group: '基础内容块',
      label: '代码块',
      description: '等宽字体代码片段',
      icon: 'code',
      keywords: ['code', 'pre', '代码'],
      action: (ed) => ed.chain().focus().toggleCodeBlock().run(),
    },
    {
      key: 'quote',
      group: '基础内容块',
      label: '引用块',
      description: '强调说明或摘录',
      icon: 'quote',
      keywords: ['quote', 'blockquote', '引用'],
      action: (ed) => ed.chain().focus().toggleBlockquote().run(),
    },
    {
      key: 'divider',
      group: '基础内容块',
      label: '分割线',
      description: '视觉分隔水平线',
      icon: 'minus',
      keywords: ['hr', 'divider', 'line', '分割'],
      action: (ed) => ed.chain().focus().setHorizontalRule().run(),
    },
    {
      key: 'subpage',
      group: '基础内容块',
      label: '新建子页面',
      description: '在当前文档下创建子文档节点',
      icon: 'file-plus',
      keywords: ['page', 'subpage', 'doc', '子页面'],
      action: () => emit('create-subpage'),
    },
    {
      key: 'vork-card',
      group: 'Vork UI · 富文本容器',
      label: '卡片容器',
      description: '支持内部继续协同富文本编辑的卡片块',
      badge: 'VCard',
      icon: 'square',
      keywords: ['card', 'callout', 'vcard', '卡片', '提示框', 'vork'],
      action: (ed) => ed.chain().focus().insertVorkContainer('card').run(),
    },
    {
      key: 'vork-collapsible',
      group: 'Vork UI · 富文本容器',
      label: '折叠块',
      description: '可展开/收起的富文本协同详情区',
      badge: 'VCollapsible',
      icon: 'chevron-down',
      keywords: ['collapsible', 'toggle', 'accordion', 'vcollapsible', '折叠', 'vork'],
      action: (ed) => ed.chain().focus().insertVorkContainer('collapsible').run(),
    },
  ];

  const pluginCommands: ISlashCommandItem[] = (props.plugins ?? []).map((plugin) => ({
    key: `plugin-${plugin.id}`,
    group: 'VorkHub · 空间插件',
    label: plugin.name,
    description: plugin.description || 'HTML 沙盒渲染插件',
    badge: 'HTML',
    icon: plugin.icon || 'code',
    keywords: ['plugin', 'html', 'vorkhub', '插件', plugin.name, plugin.description],
    action: (ed) =>
      ed
        .chain()
        .focus()
        .insertVorkPlugin({
          pluginId: plugin.id,
          pluginName: plugin.name,
          height: null,
        })
        .run(),
  }));

  const widgetCommands: ISlashCommandItem[] = VORK_WIDGET_REGISTRY.map((widget) => ({
    key: `vork-${widget.type}`,
    group: CATEGORY_GROUP_LABEL[widget.category] ?? 'Vork UI 组件',
    label: widget.label,
    description: widget.description,
    badge: widget.componentName,
    icon: widget.icon,
    keywords: widget.keywords,
    action: (ed) => ed.chain().focus().insertVorkWidget(widget.type).run(),
  }));

  return [...baseCommands, ...pluginCommands, ...widgetCommands];
});

const filtered = computed<ISlashCommandItem[]>(() => {
  const q = props.query.trim().toLowerCase();
  if (!q) return commands.value;
  return commands.value.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      (item.badge?.toLowerCase().includes(q) ?? false) ||
      item.keywords.some((kw) => kw.toLowerCase().includes(q)),
  );
});

const groupedItems = computed<ISlashCommandGroup[]>(() => {
  const map = new Map<string, Array<{ item: ISlashCommandItem; flatIndex: number }>>();
  filtered.value.forEach((item, flatIndex) => {
    const bucket = map.get(item.group) ?? [];
    bucket.push({ item, flatIndex });
    map.set(item.group, bucket);
  });
  return Array.from(map.entries()).map(([name, items]) => ({ name, items }));
});

function setItemEl(key: string, el: unknown): void {
  if (el instanceof HTMLElement) {
    itemElements.set(key, el);
  } else {
    itemElements.delete(key);
  }
}

function scrollActiveIntoView(): void {
  void nextTick(() => {
    const activeItem = filtered.value[selectedIndex.value];
    if (!activeItem) return;
    const el = itemElements.get(activeItem.key);
    el?.scrollIntoView({ block: 'nearest' });
  });
}

watch(filtered, () => {
  selectedIndex.value = 0;
  interactionMode.value = 'keyboard';
  void nextTick(() => {
    if (menuRef.value) {
      menuRef.value.scrollTop = 0;
    }
  });
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      selectedIndex.value = 0;
      interactionMode.value = 'keyboard';
      lastPointerX = -1;
      lastPointerY = -1;
      void nextTick(() => {
        if (menuRef.value) {
          menuRef.value.scrollTop = 0;
        }
      });
    }
  },
);

function handleMenuMouseMove(event: MouseEvent): void {
  if (lastPointerX < 0 || lastPointerY < 0) {
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    return;
  }
  const movedEnough =
    Math.abs(event.clientX - lastPointerX) > 2 || Math.abs(event.clientY - lastPointerY) > 2;
  if (movedEnough) {
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    interactionMode.value = 'mouse';
  }
}

function handleItemMouseEnter(flatIndex: number): void {
  if (interactionMode.value !== 'mouse') return;
  selectedIndex.value = flatIndex;
}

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
  if (!props.open) return false;
  if (key === 'Escape') {
    emit('close');
    return true;
  }
  if (filtered.value.length === 0) return false;
  if (key === 'ArrowDown') {
    interactionMode.value = 'keyboard';
    selectedIndex.value = (selectedIndex.value + 1) % filtered.value.length;
    scrollActiveIntoView();
    return true;
  }
  if (key === 'ArrowUp') {
    interactionMode.value = 'keyboard';
    selectedIndex.value = (selectedIndex.value - 1 + filtered.value.length) % filtered.value.length;
    scrollActiveIntoView();
    return true;
  }
  if (key === 'Enter') {
    const target = filtered.value[selectedIndex.value];
    if (target) executeItem(target);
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
      ref="menuRef"
      class="vs-slash-menu"
      :class="`vs-slash-menu--${interactionMode}`"
      :style="{ top: `${position.top}px`, left: `${position.left}px` }"
      role="listbox"
      aria-label="插入块与组件菜单"
      @mousemove="handleMenuMouseMove"
    >
      <div v-if="filtered.length === 0" class="vs-slash-menu__empty">无匹配命令或组件</div>

      <div v-for="group in groupedItems" :key="group.name" class="vs-slash-menu__group">
        <div class="vs-slash-menu__head">{{ group.name }}</div>
        <button
          v-for="{ item, flatIndex } in group.items"
          :key="item.key"
          :ref="(el) => setItemEl(item.key, el)"
          type="button"
          role="option"
          class="vs-slash-menu__item"
          :class="{ 'vs-slash-menu__item--active': flatIndex === selectedIndex }"
          :aria-selected="flatIndex === selectedIndex"
          @mousedown.prevent="executeItem(item)"
          @mouseenter="handleItemMouseEnter(flatIndex)"
        >
          <span class="vs-slash-menu__icon">
            <v-icon :name="item.icon" :size="15" />
          </span>
          <span class="vs-slash-menu__text">
            <span class="vs-slash-menu__row">
              <span class="vs-slash-menu__label">{{ item.label }}</span>
              <span v-if="item.badge" class="vs-slash-menu__badge">{{ item.badge }}</span>
            </span>
            <span class="vs-slash-menu__desc">{{ item.description }}</span>
          </span>
        </button>
      </div>
    </div>
  </teleport>
</template>

<style scoped>
.vs-slash-menu {
  position: fixed;
  z-index: var(--vk-z-dropdown);
  width: 300px;
  max-height: 360px;
  overflow-y: auto;
  padding: 6px;
  border-radius: var(--vk-radius-lg);
  border: 1px solid var(--vk-border);
  background: var(--vk-bg-surface);
  box-shadow: var(--vk-shadow-lg);
  scroll-padding-block: 8px;
}

.vs-slash-menu__group + .vs-slash-menu__group {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--vk-border-subtle);
}

.vs-slash-menu__head {
  padding: 4px 8px 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--vk-text-muted);
}

.vs-slash-menu__empty {
  padding: 16px 8px;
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

.vs-slash-menu__item--active {
  background: var(--vk-bg-elevated);
}

.vs-slash-menu--keyboard .vs-slash-menu__item--active {
  box-shadow: inset 2px 0 0 var(--vk-accent);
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

.vs-slash-menu__item--active .vs-slash-menu__icon {
  border-color: color-mix(in srgb, var(--vk-accent) 35%, var(--vk-border-subtle));
  color: var(--vk-accent);
}

.vs-slash-menu__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.vs-slash-menu__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.vs-slash-menu__label {
  font-size: 13px;
  font-weight: 500;
  color: var(--vk-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vs-slash-menu__badge {
  flex-shrink: 0;
  font-family: var(--vk-font-mono);
  font-size: 10.5px;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--vk-bg-canvas);
  border: 1px solid var(--vk-border-subtle);
  color: var(--vk-text-muted);
}

.vs-slash-menu__desc {
  font-size: 11.5px;
  color: var(--vk-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
