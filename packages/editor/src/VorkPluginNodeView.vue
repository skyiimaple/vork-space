<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/vue-3';
import { VBadge, VButton, VCodeBlock, VIcon } from 'vork-ui';
import { SPACE_PLUGINS_KEY } from './extensions/vork-plugin-extension';

const props = defineProps<NodeViewProps>();
const pluginsRef = inject(SPACE_PLUGINS_KEY, null);

const instanceId = `vplg_${Math.random().toString(36).slice(2, 10)}`;
const measuredHeight = ref<number | null>(null);
const showSource = ref(false);

const pluginId = computed<string>(() => String(props.node.attrs.pluginId ?? ''));
const fallbackName = computed<string>(() => String(props.node.attrs.pluginName ?? 'HTML 插件'));
const manualHeight = computed<number | null>(() => {
  const raw = props.node.attrs.height;
  const num = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(num) && num >= 100 ? num : null;
});

const plugin = computed(() => pluginsRef?.value.find((item) => item.id === pluginId.value) ?? null);

const isEditable = computed<boolean>(() => props.editor?.isEditable ?? true);

const displayHeight = computed<number>(() => {
  if (manualHeight.value !== null) return manualHeight.value;
  if (measuredHeight.value !== null) return measuredHeight.value;
  return plugin.value?.defaultHeight ?? 320;
});

const wrappedSrcdoc = computed<string>(() => {
  const raw = plugin.value?.htmlContent ?? '';
  if (!raw.trim()) return '';
  const resizeScript = `<script>(function(){var id=${JSON.stringify(instanceId)};function report(){try{var h=Math.max(document.documentElement.scrollHeight||0,document.body?document.body.scrollHeight:0);if(h>0){window.parent.postMessage({type:'vork-plugin-resize',instanceId:id,height:h},'*');}}catch(e){}}window.addEventListener('load',function(){report();setTimeout(report,150);});if(typeof ResizeObserver!=='undefined'){var ro=new ResizeObserver(report);ro.observe(document.documentElement);if(document.body)ro.observe(document.body);}report();})();<\/script>`;
  if (/<\/body>/i.test(raw)) {
    return raw.replace(/<\/body>/i, `${resizeScript}</body>`);
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;box-sizing:border-box;}</style></head><body>${raw}${resizeScript}</body></html>`;
});

function handleMessage(event: MessageEvent): void {
  const data = event.data as
    { type?: string; instanceId?: string; height?: number } | null | undefined;
  if (!data || data.type !== 'vork-plugin-resize' || data.instanceId !== instanceId) return;
  if (typeof data.height === 'number' && Number.isFinite(data.height)) {
    measuredHeight.value = Math.min(1600, Math.max(100, Math.ceil(data.height) + 8));
  }
}

onMounted(() => {
  window.addEventListener('message', handleMessage);
});

onBeforeUnmount(() => {
  window.removeEventListener('message', handleMessage);
});

function adjustHeight(delta: number): void {
  const next = Math.min(1600, Math.max(120, displayHeight.value + delta));
  props.updateAttributes({ height: next });
}

function resetAutoHeight(): void {
  props.updateAttributes({ height: null });
}

function handleDelete(): void {
  props.deleteNode();
}
</script>

<template>
  <node-view-wrapper
    class="vs-plugin-node"
    :class="{ 'vs-plugin-node--selected': selected }"
    data-type="vork-plugin"
  >
    <div class="vs-plugin-node__bar" contenteditable="false">
      <div class="vs-plugin-node__meta">
        <v-icon :name="plugin?.icon || 'code'" :size="13" />
        <span class="vs-plugin-node__name">{{ plugin?.name || fallbackName }}</span>
        <v-badge tone="accent">HTML 沙盒</v-badge>
      </div>
      <div class="vs-plugin-node__actions">
        <v-button v-if="plugin" variant="ghost" size="sm" @click.stop="showSource = !showSource">
          {{ showSource ? '预览' : '源码' }}
        </v-button>
        <template v-if="isEditable && plugin && !showSource">
          <v-button variant="ghost" size="sm" @click.stop="adjustHeight(-80)">-高度</v-button>
          <v-button variant="ghost" size="sm" @click.stop="adjustHeight(80)">+高度</v-button>
          <v-button
            v-if="manualHeight !== null"
            variant="ghost"
            size="sm"
            @click.stop="resetAutoHeight"
          >
            自适应
          </v-button>
        </template>
        <v-button v-if="isEditable" variant="ghost" size="sm" @click.stop="handleDelete">
          删除
        </v-button>
      </div>
    </div>

    <div v-if="!plugin" class="vs-plugin-node__missing" contenteditable="false">
      <v-icon name="alert-circle" :size="16" />
      <span>插件「{{ fallbackName }}」已被移除或尚未加载</span>
    </div>

    <div v-else-if="showSource" class="vs-plugin-node__source" contenteditable="false">
      <v-code-block :code="plugin.htmlContent" language="html" />
    </div>

    <div v-else class="vs-plugin-node__frame-wrap" contenteditable="false">
      <iframe
        class="vs-plugin-node__iframe"
        sandbox="allow-scripts"
        :srcdoc="wrappedSrcdoc"
        :style="{ height: `${displayHeight}px` }"
        :title="plugin.name"
      />
    </div>
  </node-view-wrapper>
</template>

<style scoped>
.vs-plugin-node {
  position: relative;
  margin: 10px 0;
  border-radius: var(--vk-radius-lg);
  border: 1px solid var(--vk-border-subtle);
  background: var(--vk-bg-surface);
  overflow: hidden;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.vs-plugin-node:hover,
.vs-plugin-node--selected {
  border-color: var(--vk-border);
}

.vs-plugin-node--selected {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--vk-accent) 22%, transparent);
}

.vs-plugin-node__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 10px;
  border-bottom: 1px solid var(--vk-border-subtle);
  background: var(--vk-bg-elevated);
}

.vs-plugin-node__meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--vk-text-secondary);
}

.vs-plugin-node__name {
  font-size: 12px;
  font-weight: 600;
  color: var(--vk-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vs-plugin-node__actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.vs-plugin-node__frame-wrap {
  width: 100%;
  background: #ffffff;
}

.vs-plugin-node__iframe {
  display: block;
  width: 100%;
  border: none;
  background: transparent;
}

.vs-plugin-node__source {
  padding: 10px;
  max-height: 420px;
  overflow: auto;
}

.vs-plugin-node__missing {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 18px 16px;
  font-size: 13px;
  color: var(--vk-text-muted);
}
</style>
