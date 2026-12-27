<script setup lang="ts">
import { ref, watch } from 'vue';
import {
  VBadge,
  VButton,
  VEmptyState,
  VFileDropzone,
  VFormField,
  VIcon,
  VIconButton,
  VInput,
  VModal,
  VTextarea,
  useToast,
} from 'vork-ui';
import type { ISpacePlugin } from '@vork-stack/space-core';
import { useWorkspaceStore } from '@/store/workspace-store';

export interface IWorkspacePluginsModalProps {
  open: boolean;
}

const props = defineProps<IWorkspacePluginsModalProps>();

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const workspaceStore = useWorkspaceStore();
const toast = useToast();

const editingPluginId = ref<string | null>(null);
const previewPluginId = ref<string | null>(null);
const name = ref('');
const description = ref('');
const htmlContent = ref('');
const defaultHeight = ref('320');
const submitting = ref(false);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      void workspaceStore.loadPlugins();
    } else {
      resetForm();
      previewPluginId.value = null;
    }
  },
);

function resetForm(): void {
  editingPluginId.value = null;
  name.value = '';
  description.value = '';
  htmlContent.value = '';
  defaultHeight.value = '320';
}

function startEdit(plugin: ISpacePlugin): void {
  editingPluginId.value = plugin.id;
  name.value = plugin.name;
  description.value = plugin.description;
  htmlContent.value = plugin.htmlContent;
  defaultHeight.value = String(plugin.defaultHeight || 320);
}

async function handleFileSelect(files: File[]): Promise<void> {
  const file = files[0];
  if (!file) return;
  try {
    const text = await file.text();
    htmlContent.value = text;
    if (!name.value.trim()) {
      name.value = file.name.replace(/\.(html?|txt)$/i, '').slice(0, 60);
    }
    toast.success(`已读取文件「${file.name}」`);
  } catch {
    toast.error('读取 HTML 文件失败');
  }
}

function handleFileError(message: string): void {
  toast.error(message);
}

async function handleSubmit(): Promise<void> {
  const trimmedName = name.value.trim();
  const rawHtml = htmlContent.value.trim();
  if (!trimmedName) {
    toast.warning('请输入插件名称');
    return;
  }
  if (!rawHtml) {
    toast.warning('请上传 HTML 文件或粘贴 HTML 源码');
    return;
  }
  const heightNum = Math.min(1600, Math.max(120, Number(defaultHeight.value) || 320));
  submitting.value = true;
  try {
    if (editingPluginId.value) {
      await workspaceStore.updatePlugin(editingPluginId.value, {
        name: trimmedName,
        description: description.value.trim(),
        htmlContent: rawHtml,
        defaultHeight: heightNum,
      });
      toast.success(`已更新插件「${trimmedName}」`);
    } else {
      await workspaceStore.createPlugin({
        name: trimmedName,
        description: description.value.trim(),
        htmlContent: rawHtml,
        defaultHeight: heightNum,
      });
      toast.success(`已上架插件「${trimmedName}」，现在可在文档中输入 / 插入`);
    }
    resetForm();
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '保存插件失败');
  } finally {
    submitting.value = false;
  }
}

async function handleDelete(plugin: ISpacePlugin): Promise<void> {
  try {
    await workspaceStore.deletePlugin(plugin.id);
    if (editingPluginId.value === plugin.id) resetForm();
    if (previewPluginId.value === plugin.id) previewPluginId.value = null;
    toast.info(`已移除插件「${plugin.name}」`);
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '删除插件失败');
  }
}
</script>

<template>
  <v-modal
    :open="open"
    title="VorkHub · 空间插件库"
    size="lg"
    @update:open="emit('update:open', $event)"
  >
    <div class="vs-plugins">
      <section v-if="workspaceStore.canEdit" class="vs-plugins__form">
        <div class="vs-plugins__form-head">
          <h3>{{ editingPluginId ? '编辑 HTML 插件' : '上传单文件 HTML 插件' }}</h3>
          <v-button v-if="editingPluginId" variant="ghost" size="sm" @click="resetForm">
            取消编辑
          </v-button>
        </div>

        <v-file-dropzone
          accept=".html,.htm,text/html"
          :max-size-bytes="512 * 1024"
          title="拖拽 .html 文件到这里，或点击选择"
          hint="单个文件不超过 512 KB，上传后自动在沙盒 iframe 中隔离运行"
          @select="handleFileSelect"
          @error="handleFileError"
        />

        <div class="vs-plugins__row">
          <v-form-field label="插件名称" required>
            <v-input v-model="name" placeholder="例如：项目进度甘特图 / KPI 仪表盘" />
          </v-form-field>
          <v-form-field label="默认高度 (px)">
            <v-input v-model="defaultHeight" placeholder="320" />
          </v-form-field>
        </div>

        <v-form-field label="简介（可选）">
          <v-input v-model="description" placeholder="说明该插件的用途，将显示在 / 菜单中" />
        </v-form-field>

        <v-form-field label="HTML 源码" required>
          <v-textarea
            v-model="htmlContent"
            :rows="5"
            placeholder="可直接粘贴完整 HTML 源码（支持内联 <style> 与 <script>），或通过上方拖拽 .html 自动填充…"
          />
        </v-form-field>

        <div class="vs-plugins__submit">
          <span class="vs-plugins__tip">所有插件在独立沙盒中运行，无法访问主站登录态。</span>
          <v-button variant="primary" size="sm" :loading="submitting" @click="handleSubmit">
            {{ editingPluginId ? '保存修改' : '上架到当前空间' }}
          </v-button>
        </div>
      </section>

      <section class="vs-plugins__list">
        <div class="vs-plugins__list-head">
          <h3>已上架插件（{{ workspaceStore.plugins.length }}）</h3>
          <span class="vs-plugins__tip">在任意文档中输入 / 即可插入</span>
        </div>

        <v-empty-state
          v-if="workspaceStore.plugins.length === 0"
          icon="code"
          title="当前空间还没有插件"
          description="上传一个自包含 .html 文件后，全空间成员都可在文档中直接插入并实时预览。"
        />

        <div v-else class="vs-plugins__items">
          <div v-for="plugin in workspaceStore.plugins" :key="plugin.id" class="vs-plugins__item">
            <div class="vs-plugins__item-top">
              <div class="vs-plugins__item-info">
                <span class="vs-plugins__item-icon">
                  <v-icon :name="plugin.icon || 'code'" :size="15" />
                </span>
                <div class="vs-plugins__item-text">
                  <div class="vs-plugins__item-title">
                    <strong>{{ plugin.name }}</strong>
                    <v-badge tone="accent">HTML</v-badge>
                  </div>
                  <p>{{ plugin.description || 'HTML 沙盒渲染插件' }}</p>
                </div>
              </div>
              <div class="vs-plugins__item-actions">
                <v-button
                  variant="ghost"
                  size="sm"
                  @click="previewPluginId = previewPluginId === plugin.id ? null : plugin.id"
                >
                  {{ previewPluginId === plugin.id ? '收起预览' : '预览' }}
                </v-button>
                <v-icon-button
                  v-if="workspaceStore.canEdit"
                  icon="edit"
                  size="sm"
                  label="编辑插件"
                  @click="startEdit(plugin)"
                />
                <v-icon-button
                  v-if="workspaceStore.canEdit"
                  icon="trash"
                  size="sm"
                  label="删除插件"
                  @click="handleDelete(plugin)"
                />
              </div>
            </div>

            <div v-if="previewPluginId === plugin.id" class="vs-plugins__preview">
              <iframe
                sandbox="allow-scripts"
                :srcdoc="plugin.htmlContent"
                :style="{ height: `${Math.min(360, plugin.defaultHeight || 260)}px` }"
                :title="plugin.name"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  </v-modal>
</template>

<style scoped lang="scss">
@use '@/styles/variables.scss' as *;

.vs-plugins {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.vs-plugins__form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 18px;
  border-bottom: 1px solid $color-border-subtle;
}

.vs-plugins__form-head,
.vs-plugins__list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;

  h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: $color-text-primary;
  }
}

.vs-plugins__row {
  display: grid;
  grid-template-columns: 1fr 140px;
  gap: 12px;
}

.vs-plugins__submit {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.vs-plugins__tip {
  font-size: 12px;
  color: $color-text-muted;
}

.vs-plugins__list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.vs-plugins__items {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vs-plugins__item {
  border: 1px solid $color-border;
  border-radius: $radius-md;
  background: $color-bg-surface;
  overflow: hidden;
}

.vs-plugins__item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
}

.vs-plugins__item-info {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.vs-plugins__item-icon {
  width: 30px;
  height: 30px;
  border-radius: $radius-sm;
  border: 1px solid $color-border-subtle;
  background: $color-bg-elevated;
  color: $color-accent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.vs-plugins__item-text {
  min-width: 0;

  p {
    margin: 2px 0 0;
    font-size: 12px;
    color: $color-text-muted;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.vs-plugins__item-title {
  display: flex;
  align-items: center;
  gap: 6px;

  strong {
    font-size: 13.5px;
    color: $color-text-primary;
  }
}

.vs-plugins__item-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.vs-plugins__preview {
  border-top: 1px solid $color-border-subtle;
  background: #ffffff;

  iframe {
    display: block;
    width: 100%;
    border: none;
  }
}
</style>
