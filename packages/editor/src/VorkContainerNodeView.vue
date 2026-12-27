<script setup lang="ts">
import { computed, ref } from 'vue';
import { NodeViewContent, NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3';
import { VCard, VCollapsible, VIcon, VInput, VSelect, type VSelectOption } from 'vork-ui';
import type { VorkContainerType } from './extensions/vork-container-extension';

const props = defineProps(nodeViewProps);

const configOpen = ref(false);

const paddingOptions: readonly VSelectOption[] = [
  { label: '紧凑 (sm)', value: 'sm' },
  { label: '标准 (md)', value: 'md' },
  { label: '宽松 (lg)', value: 'lg' },
];

const containerType = computed<VorkContainerType>(() =>
  props.node.attrs.containerType === 'collapsible' ? 'collapsible' : 'card',
);
const title = computed(() => String(props.node.attrs.title ?? ''));
const subtitle = computed(() => String(props.node.attrs.subtitle ?? ''));
const defaultOpen = computed(() => props.node.attrs.defaultOpen !== false);
const padding = computed<'sm' | 'md' | 'lg'>(() => {
  const val = String(props.node.attrs.padding ?? 'md');
  return val === 'sm' || val === 'lg' ? val : 'md';
});

function updateAttr(key: string, value: unknown): void {
  if (!props.editor.isEditable) return;
  props.updateAttributes({ [key]: value });
}

function toggleType(): void {
  updateAttr('containerType', containerType.value === 'card' ? 'collapsible' : 'card');
}
</script>

<template>
  <node-view-wrapper
    class="vs-container-node"
    :class="{ 'vs-container-node--selected': selected }"
    data-type="vork-container"
  >
    <div
      v-if="editor.isEditable"
      class="vs-container-node__bar"
      contenteditable="false"
      @mousedown.stop
    >
      <span class="vs-container-node__tag">
        <v-icon :name="containerType === 'card' ? 'square' : 'chevron-down'" :size="12" />
        <span>{{ containerType === 'card' ? 'VCard 卡片容器' : 'VCollapsible 折叠块' }}</span>
      </span>

      <div class="vs-container-node__actions">
        <button
          type="button"
          class="vs-container-node__btn"
          title="切换卡片 / 折叠块"
          @click="toggleType"
        >
          <span>切换为{{ containerType === 'card' ? '折叠块' : '卡片' }}</span>
        </button>
        <button
          type="button"
          class="vs-container-node__btn"
          :class="{ 'vs-container-node__btn--active': configOpen }"
          @click="configOpen = !configOpen"
        >
          <v-icon name="sliders" :size="12" />
          <span>标题配置</span>
        </button>
        <button
          type="button"
          class="vs-container-node__btn vs-container-node__btn--danger"
          title="删除容器"
          @click="deleteNode()"
        >
          <v-icon name="trash-2" :size="12" />
        </button>
      </div>
    </div>

    <div
      v-if="configOpen && editor.isEditable"
      class="vs-container-node__config"
      contenteditable="false"
      @keydown.stop
      @mousedown.stop
    >
      <div class="vs-container-node__field">
        <span class="vs-container-node__field-label">标题</span>
        <v-input
          size="sm"
          :model-value="title"
          @update:model-value="updateAttr('title', String($event ?? ''))"
        />
      </div>

      <div v-if="containerType === 'card'" class="vs-container-node__field">
        <span class="vs-container-node__field-label">副标题</span>
        <v-input
          size="sm"
          :model-value="subtitle"
          @update:model-value="updateAttr('subtitle', String($event ?? ''))"
        />
      </div>

      <div v-if="containerType === 'card'" class="vs-container-node__field">
        <span class="vs-container-node__field-label">内边距</span>
        <v-select
          size="sm"
          :model-value="padding"
          :options="paddingOptions"
          @update:model-value="updateAttr('padding', String($event ?? 'md'))"
        />
      </div>
    </div>

    <v-card
      v-if="containerType === 'card'"
      :title="title || undefined"
      :subtitle="subtitle || undefined"
      :padding="padding"
    >
      <node-view-content class="vs-container-node__content" />
    </v-card>

    <v-collapsible v-else :title="title || '点击展开详细内容'" :default-open="defaultOpen">
      <node-view-content class="vs-container-node__content" />
    </v-collapsible>
  </node-view-wrapper>
</template>

<style scoped>
.vs-container-node {
  position: relative;
  margin: 14px 0;
  border-radius: var(--vk-radius-lg);
}

.vs-container-node--selected {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--vk-accent) 22%, transparent);
}

.vs-container-node__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 8px;
  margin-bottom: 4px;
  border-radius: var(--vk-radius-md);
  background: var(--vk-bg-elevated);
  border: 1px solid var(--vk-border-subtle);
  opacity: 0;
  transition: opacity 0.14s ease;
}

.vs-container-node:hover .vs-container-node__bar,
.vs-container-node--selected .vs-container-node__bar {
  opacity: 1;
}

.vs-container-node__tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--vk-text-secondary);
}

.vs-container-node__actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.vs-container-node__btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 7px;
  border: none;
  border-radius: var(--vk-radius-sm);
  background: transparent;
  color: var(--vk-text-secondary);
  font-size: 11.5px;
  cursor: pointer;
}

.vs-container-node__btn:hover {
  background: var(--vk-bg-hover);
  color: var(--vk-text-primary);
}

.vs-container-node__btn--active {
  background: var(--vk-accent-soft);
  color: var(--vk-accent);
}

.vs-container-node__btn--danger:hover {
  background: color-mix(in srgb, var(--vk-danger, #dc2626) 12%, transparent);
  color: var(--vk-danger, #dc2626);
}

.vs-container-node__config {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px 10px;
  padding: 10px 12px;
  margin-bottom: 8px;
  border-radius: var(--vk-radius-md);
  border: 1px solid var(--vk-border);
  background: var(--vk-bg-surface);
}

.vs-container-node__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.vs-container-node__field-label {
  font-size: 11.5px;
  color: var(--vk-text-secondary);
}

.vs-container-node__content {
  min-height: 28px;
}
</style>
