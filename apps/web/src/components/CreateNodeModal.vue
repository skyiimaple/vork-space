<script setup lang="ts">
import { ref, watch } from 'vue';
import { VButton, VFormField, VInput, VModal, VSegmented } from 'vork-ui';
import type { NodeKindType } from '@vork-stack/space-core';

export interface ICreateNodeModalProps {
  open: boolean;
  defaultType?: NodeKindType;
}

const props = withDefaults(defineProps<ICreateNodeModalProps>(), {
  defaultType: 'page',
});

const emit = defineEmits<{
  'update:open': [value: boolean];
  submit: [payload: { type: NodeKindType; title: string }];
}>();

const title = ref('');
const selectedType = ref<NodeKindType>(props.defaultType);

const typeOptions = [
  { label: '文档页面', value: 'page', icon: 'file-text' },
  { label: '讨论频道', value: 'channel', icon: 'message-square' },
  { label: '空间目录', value: 'space', icon: 'folder' },
];

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      title.value = '';
      selectedType.value = props.defaultType;
    }
  },
);

function handleSubmit(): void {
  const trimmed = title.value.trim();
  if (!trimmed) return;
  emit('submit', { type: selectedType.value, title: trimmed });
  emit('update:open', false);
}
</script>

<template>
  <v-modal
    :open="open"
    title="新建协作节点"
    description="节点将立即写入本地并自动排队同步至服务端"
    size="sm"
    @update:open="emit('update:open', $event)"
  >
    <div class="vs-create-modal">
      <v-form-field label="节点类型">
        <v-segmented
          :model-value="selectedType"
          :options="typeOptions"
          @update:model-value="selectedType = $event as NodeKindType"
        />
      </v-form-field>

      <v-form-field label="名称">
        <v-input
          v-model="title"
          placeholder="例如：架构评审纪要、产品讨论…"
          @keydown.enter.prevent="handleSubmit"
        />
      </v-form-field>
    </div>

    <template #footer>
      <v-button variant="ghost" @click="emit('update:open', false)">取消</v-button>
      <v-button variant="primary" :disabled="!title.trim()" @click="handleSubmit">创建</v-button>
    </template>
  </v-modal>
</template>

<style scoped lang="scss">
.vs-create-modal {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
