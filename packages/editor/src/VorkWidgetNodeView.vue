<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3';
import { VIcon, VInput, VSelect, VSwitch, VTextarea } from 'vork-ui';
import {
  cloneWidgetProps,
  getVorkWidgetDefinition,
  type IVorkWidgetField,
} from './vork-widget-registry';

const props = defineProps(nodeViewProps);

const inspectorOpen = ref(false);
const codeOpen = ref(false);
const copied = ref(false);
const jsonDrafts = ref<Record<string, string>>({});
const jsonErrors = ref<Record<string, string>>({});

/** 本地交互态（让表单/按钮/分页/点赞等组件在文档与演示模式下可实时体验） */
const localModel = ref<unknown>(undefined);
const localLiked = ref(false);
const localLikeCount = ref(0);
const localPageIndex = ref(1);
const localApprovalStatus = ref<'pending' | 'approved' | 'rejected'>('pending');

const widgetType = computed(() => String(props.node.attrs.widgetType ?? 'stat-card'));
const definition = computed(() => getVorkWidgetDefinition(widgetType.value));
const demoMode = computed(() => Boolean(props.node.attrs.demoMode));
const slotText = computed(() => String(props.node.attrs.slotText ?? ''));

const rawWidgetProps = computed<Record<string, unknown>>(() => {
  const attrsProps = props.node.attrs.widgetProps;
  const base = definition.value ? cloneWidgetProps(definition.value.defaultProps) : {};
  if (attrsProps && typeof attrsProps === 'object' && !Array.isArray(attrsProps)) {
    return { ...base, ...(attrsProps as Record<string, unknown>) };
  }
  return base;
});

watch(
  rawWidgetProps,
  (nextProps) => {
    const def = definition.value;
    if (!def) return;
    if (def.interactiveModelProp) {
      localModel.value = nextProps[def.interactiveModelProp];
    }
    if (def.type === 'like-button') {
      localLiked.value = Boolean(nextProps.liked);
      localLikeCount.value = Number(nextProps.count ?? 0);
    }
    if (def.type === 'pagination') {
      localPageIndex.value = Number(nextProps.pageIndex ?? 1);
    }
    if (def.type === 'ai-approval-card') {
      const st = nextProps.status;
      localApprovalStatus.value = st === 'approved' || st === 'rejected' ? st : 'pending';
    }
    for (const field of def.fields) {
      if (field.type === 'json' && !(field.key in jsonErrors.value)) {
        jsonDrafts.value[field.key] = JSON.stringify(nextProps[field.key] ?? [], null, 2);
      }
    }
  },
  { immediate: true, deep: true },
);

const resolvedProps = computed<Record<string, unknown>>(() => {
  const def = definition.value;
  const merged: Record<string, unknown> = { ...rawWidgetProps.value };
  if (!def) return merged;
  if (def.interactiveModelProp && localModel.value !== undefined) {
    merged[def.interactiveModelProp] = localModel.value;
  }
  if (def.type === 'like-button') {
    merged.liked = localLiked.value;
    merged.count = localLikeCount.value;
  }
  if (def.type === 'pagination') {
    merged.pageIndex = localPageIndex.value;
  }
  if (def.type === 'ai-approval-card') {
    merged.status = localApprovalStatus.value;
  }
  return merged;
});

const dynamicListeners = computed<Record<string, (...args: unknown[]) => void>>(() => {
  const def = definition.value;
  if (!def) return {};
  const handlers: Record<string, (...args: unknown[]) => void> = {};
  if (def.interactiveModelProp) {
    handlers[`onUpdate:${def.interactiveModelProp}`] = (val: unknown) => {
      localModel.value = val;
    };
  }
  if (def.type === 'like-button') {
    handlers.onClick = () => {
      localLiked.value = !localLiked.value;
      localLikeCount.value += localLiked.value ? 1 : -1;
    };
  }
  if (def.type === 'pagination') {
    handlers['onUpdate:pageIndex'] = (val: unknown) => {
      localPageIndex.value = Number(val) || 1;
    };
  }
  if (def.type === 'ai-approval-card') {
    handlers.onApprove = () => {
      localApprovalStatus.value = 'approved';
    };
    handlers.onReject = () => {
      localApprovalStatus.value = 'rejected';
    };
  }
  return handlers;
});

const generatedSnippet = computed(() => {
  const def = definition.value;
  if (!def) return '';
  const attrLines: string[] = [];
  for (const [key, val] of Object.entries(resolvedProps.value)) {
    if (val === undefined || val === '') continue;
    if (typeof val === 'string') {
      if (val.includes('\n')) {
        attrLines.push(`  :${key}="${JSON.stringify(val)}"`);
      } else {
        attrLines.push(`  ${key}="${val.replace(/"/g, '&quot;')}"`);
      }
    } else if (typeof val === 'boolean') {
      attrLines.push(val ? `  ${key}` : `  :${key}="false"`);
    } else {
      attrLines.push(`  :${key}='${JSON.stringify(val)}'`);
    }
  }
  const openTag =
    attrLines.length > 0
      ? `<${def.componentName}\n${attrLines.join('\n')}\n`
      : `<${def.componentName}`;
  if (def.defaultSlotText !== undefined) {
    return `${openTag}>${slotText.value || def.defaultSlotText}</${def.componentName}>`;
  }
  return `${openTag}/>`;
});

function updateSingleField(field: IVorkWidgetField, value: unknown): void {
  if (!props.editor.isEditable) return;
  if (field.target === 'slot') {
    props.updateAttributes({ slotText: String(value ?? '') });
    return;
  }
  const next = { ...rawWidgetProps.value, [field.key]: value };
  props.updateAttributes({ widgetProps: next });
}

function handleJsonInput(field: IVorkWidgetField, raw: string): void {
  jsonDrafts.value[field.key] = raw;
  try {
    const parsed = JSON.parse(raw) as unknown;
    delete jsonErrors.value[field.key];
    updateSingleField(field, parsed);
  } catch {
    jsonErrors.value[field.key] = 'JSON 格式无效，请检查引号或逗号';
  }
}

function toggleDemoMode(): void {
  if (!props.editor.isEditable) return;
  props.updateAttributes({ demoMode: !demoMode.value });
}

function resetDefaults(): void {
  if (!props.editor.isEditable || !definition.value) return;
  jsonErrors.value = {};
  props.updateAttributes({
    widgetProps: cloneWidgetProps(definition.value.defaultProps),
    slotText: definition.value.defaultSlotText ?? '',
  });
}

async function copySnippet(): Promise<void> {
  if (!generatedSnippet.value) return;
  try {
    await navigator.clipboard.writeText(generatedSnippet.value);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 1500);
  } catch {
    // 忽略剪贴板权限异常
  }
}

function removeNode(): void {
  if (!props.editor.isEditable) return;
  props.deleteNode();
}
</script>

<template>
  <node-view-wrapper
    class="vs-widget-node"
    :class="{
      'vs-widget-node--selected': selected,
      'vs-widget-node--demo': demoMode,
    }"
    data-type="vork-widget"
    contenteditable="false"
  >
    <div v-if="editor.isEditable" class="vs-widget-node__bar" @mousedown.stop>
      <span class="vs-widget-node__tag">
        <v-icon :name="definition?.icon ?? 'box'" :size="12" />
        <span>{{ definition?.componentName ?? widgetType }}</span>
      </span>

      <div class="vs-widget-node__actions">
        <button
          type="button"
          class="vs-widget-node__btn"
          :class="{ 'vs-widget-node__btn--active': demoMode }"
          title="切换组件文档演示模式"
          @click="toggleDemoMode"
        >
          <v-icon name="eye" :size="12" />
          <span>{{ demoMode ? '演示态' : '文档态' }}</span>
        </button>

        <button
          type="button"
          class="vs-widget-node__btn"
          :class="{ 'vs-widget-node__btn--active': inspectorOpen }"
          title="配置组件 Props"
          @click="inspectorOpen = !inspectorOpen"
        >
          <v-icon name="sliders" :size="12" />
          <span>属性</span>
        </button>

        <button
          v-if="demoMode"
          type="button"
          class="vs-widget-node__btn"
          :class="{ 'vs-widget-node__btn--active': codeOpen }"
          title="查看 Vue 调用代码"
          @click="codeOpen = !codeOpen"
        >
          <v-icon name="code-2" :size="12" />
          <span>代码</span>
        </button>

        <button
          type="button"
          class="vs-widget-node__btn vs-widget-node__btn--danger"
          title="删除组件块"
          @click="removeNode"
        >
          <v-icon name="trash-2" :size="12" />
        </button>
      </div>
    </div>

    <div class="vs-widget-node__stage" @keydown.stop @mousedown.stop>
      <template v-if="definition">
        <component :is="definition.component" v-bind="{ ...resolvedProps, ...dynamicListeners }">
          <template v-if="definition.defaultSlotText !== undefined">
            {{ slotText || definition.defaultSlotText }}
          </template>
        </component>
      </template>
      <div v-else class="vs-widget-node__fallback">
        未注册的 Vork UI 组件：<code>{{ widgetType }}</code>
      </div>
    </div>

    <div v-if="demoMode && codeOpen" class="vs-widget-node__code" @keydown.stop @mousedown.stop>
      <div class="vs-widget-node__code-head">
        <span>Vue 模板调用代码</span>
        <button type="button" class="vs-widget-node__btn" @click="copySnippet">
          <v-icon :name="copied ? 'check' : 'copy'" :size="12" />
          <span>{{ copied ? '已复制' : '复制' }}</span>
        </button>
      </div>
      <pre><code>{{ generatedSnippet }}</code></pre>
    </div>

    <div
      v-if="inspectorOpen && definition && editor.isEditable"
      class="vs-widget-node__inspector"
      @keydown.stop
      @mousedown.stop
    >
      <div class="vs-widget-node__inspector-head">
        <span>{{ definition.label }}（{{ definition.componentName }}）属性配置</span>
        <button type="button" class="vs-widget-node__btn" @click="resetDefaults">重置默认</button>
      </div>

      <div class="vs-widget-node__grid">
        <div
          v-for="field in definition.fields"
          :key="field.key"
          class="vs-widget-node__field"
          :class="{
            'vs-widget-node__field--full': field.type === 'textarea' || field.type === 'json',
            'vs-widget-node__field--check': field.type === 'boolean',
          }"
        >
          <span class="vs-widget-node__field-label">{{ field.label }}</span>

          <v-input
            v-if="field.type === 'text'"
            size="sm"
            :placeholder="field.placeholder"
            :model-value="
              field.target === 'slot' ? slotText : String(rawWidgetProps[field.key] ?? '')
            "
            @update:model-value="updateSingleField(field, String($event ?? ''))"
          />

          <v-input
            v-else-if="field.type === 'number'"
            type="number"
            size="sm"
            :model-value="Number(rawWidgetProps[field.key] ?? 0)"
            @update:model-value="updateSingleField(field, Number($event ?? 0))"
          />

          <v-select
            v-else-if="field.type === 'select'"
            size="sm"
            :options="field.options ?? []"
            :model-value="String(rawWidgetProps[field.key] ?? '')"
            @update:model-value="updateSingleField(field, String($event ?? ''))"
          />

          <v-switch
            v-else-if="field.type === 'boolean'"
            size="sm"
            :model-value="Boolean(rawWidgetProps[field.key])"
            @update:model-value="updateSingleField(field, Boolean($event))"
          />

          <v-textarea
            v-else-if="field.type === 'textarea'"
            :rows="3"
            :model-value="String(rawWidgetProps[field.key] ?? '')"
            @update:model-value="updateSingleField(field, String($event ?? ''))"
          />

          <template v-else-if="field.type === 'json'">
            <v-textarea
              :rows="5"
              mono
              :invalid="Boolean(jsonErrors[field.key])"
              :model-value="jsonDrafts[field.key] ?? ''"
              @update:model-value="handleJsonInput(field, String($event ?? ''))"
            />
            <span v-if="jsonErrors[field.key]" class="vs-widget-node__err">
              {{ jsonErrors[field.key] }}
            </span>
          </template>
        </div>
      </div>
    </div>
  </node-view-wrapper>
</template>

<style scoped>
.vs-widget-node {
  position: relative;
  margin: 6px 0;
  border-radius: var(--vk-radius-lg);
  border: 1px solid transparent;
  transition:
    border-color 0.16s ease,
    box-shadow 0.16s ease,
    background-color 0.16s ease;
}

.vs-widget-node:hover,
.vs-widget-node--selected {
  border-color: var(--vk-border);
}

.vs-widget-node--selected {
  border-color: color-mix(in srgb, var(--vk-accent) 55%, var(--vk-border));
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--vk-accent) 14%, transparent);
}

.vs-widget-node--demo {
  margin: 10px 0;
  border-color: var(--vk-border);
  background: var(--vk-bg-surface);
  overflow: hidden;
}

.vs-widget-node__bar {
  position: absolute;
  top: -14px;
  right: 8px;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 6px;
  border: 1px solid var(--vk-border);
  background: var(--vk-bg-surface);
  border-radius: var(--vk-radius-md);
  box-shadow: var(--vk-shadow-sm);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.14s ease;
}

.vs-widget-node:hover .vs-widget-node__bar,
.vs-widget-node--selected .vs-widget-node__bar {
  opacity: 1;
  pointer-events: auto;
}

.vs-widget-node--demo .vs-widget-node__bar {
  position: static;
  padding: 5px 10px;
  border: none;
  border-bottom: 1px solid var(--vk-border-subtle);
  background: var(--vk-bg-elevated);
  border-radius: var(--vk-radius-lg) var(--vk-radius-lg) 0 0;
  box-shadow: none;
  opacity: 1;
  pointer-events: auto;
}

.vs-widget-node__tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--vk-font-mono);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--vk-text-secondary);
}

.vs-widget-node__actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.vs-widget-node__btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: var(--vk-radius-sm);
  background: transparent;
  color: var(--vk-text-secondary);
  font-size: 11.5px;
  cursor: pointer;
  transition:
    background-color 0.12s ease,
    color 0.12s ease,
    border-color 0.12s ease;
}

.vs-widget-node__btn:hover {
  background: var(--vk-bg-hover);
  color: var(--vk-text-primary);
}

.vs-widget-node__btn--active {
  background: var(--vk-accent-soft);
  color: var(--vk-accent);
  border-color: color-mix(in srgb, var(--vk-accent) 28%, transparent);
}

.vs-widget-node__btn--danger:hover {
  background: color-mix(in srgb, var(--vk-danger, #dc2626) 12%, transparent);
  color: var(--vk-danger, #dc2626);
}

.vs-widget-node__stage {
  padding: 6px 8px;
}

.vs-widget-node--demo .vs-widget-node__stage {
  padding: 16px 14px;
  background-image: radial-gradient(
    color-mix(in srgb, var(--vk-border) 70%, transparent) 1px,
    transparent 1px
  );
  background-size: 14px 14px;
  background-color: var(--vk-bg-canvas);
}

.vs-widget-node__fallback {
  padding: 12px 14px;
  border-radius: var(--vk-radius-md);
  border: 1px dashed var(--vk-border);
  color: var(--vk-text-muted);
  font-size: 13px;
}

.vs-widget-node__code {
  border-top: 1px solid var(--vk-border-subtle);
  background: var(--vk-bg-code);
  padding: 10px 14px;
}

.vs-widget-node__code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 11.5px;
  color: var(--vk-text-muted);
}

.vs-widget-node__code pre {
  margin: 0;
  font-family: var(--vk-font-mono);
  font-size: 12px;
  line-height: 1.55;
  overflow-x: auto;
  color: var(--vk-text-primary);
}

.vs-widget-node__inspector {
  border-top: 1px solid var(--vk-border-subtle);
  background: var(--vk-bg-surface);
  padding: 12px 14px 14px;
  border-radius: 0 0 var(--vk-radius-lg) var(--vk-radius-lg);
}

.vs-widget-node__inspector-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--vk-text-secondary);
}

.vs-widget-node__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
}

.vs-widget-node__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.vs-widget-node__field--full {
  grid-column: 1 / -1;
}

.vs-widget-node__field--check {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  border-radius: var(--vk-radius-sm);
  border: 1px solid var(--vk-border-subtle);
  background: var(--vk-bg-canvas);
}

.vs-widget-node__field-label {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--vk-text-secondary);
}

.vs-widget-node__input,
.vs-widget-node__textarea {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius-sm);
  background: var(--vk-bg-canvas);
  color: var(--vk-text-primary);
  font-family: var(--vk-font-sans);
  font-size: 12.5px;
  padding: 6px 8px;
  outline: none;
}

.vs-widget-node__input:focus,
.vs-widget-node__textarea:focus {
  border-color: var(--vk-accent);
}

.vs-widget-node__textarea {
  resize: vertical;
  line-height: 1.5;
}

.vs-widget-node__textarea--mono {
  font-family: var(--vk-font-mono);
  font-size: 11.5px;
}

.vs-widget-node__checkbox {
  width: 15px;
  height: 15px;
  accent-color: var(--vk-accent);
  cursor: pointer;
}

.vs-widget-node__err {
  font-size: 11px;
  color: var(--vk-danger, #dc2626);
}
</style>
