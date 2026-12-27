<script setup lang="ts">
import { ref, watch } from 'vue';
import { VButton, VInput, VModal, useToast } from 'vork-ui';
import { useAuthStore } from '@/store/auth-store';
import { useWorkspaceStore } from '@/store/workspace-store';

export interface IJoinWorkspaceModalProps {
  open: boolean;
  defaultTab?: 'join' | 'create';
}

const props = withDefaults(defineProps<IJoinWorkspaceModalProps>(), {
  defaultTab: 'join',
});

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const auth = useAuthStore();
const workspaceStore = useWorkspaceStore();
const toast = useToast();

const activeTab = ref<'join' | 'create'>(props.defaultTab);
const inviteCode = ref('');
const workspaceName = ref('');
const workspaceDesc = ref('');
const loading = ref(false);
const errorMessage = ref('');

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      activeTab.value = props.defaultTab;
      inviteCode.value = '';
      workspaceName.value = '';
      workspaceDesc.value = '';
      errorMessage.value = '';
    }
  },
);

function getErrorText(err: unknown, fallback: string): string {
  const axiosErr = err as { response?: { data?: { message?: string } }; message?: string };
  return axiosErr?.response?.data?.message || axiosErr?.message || fallback;
}

async function handleSubmit(): Promise<void> {
  errorMessage.value = '';
  loading.value = true;
  try {
    if (activeTab.value === 'join') {
      const code = inviteCode.value.trim();
      if (!code) return;
      const joined = await workspaceStore.joinWorkspaceByInvite(code);
      toast.success(`已加入并切换到「${joined.name}」`);
      emit('update:open', false);
    } else {
      const name = workspaceName.value.trim();
      if (!name) return;
      const created = await workspaceStore.createWorkspace(name, workspaceDesc.value.trim());
      toast.success(`已创建工作区「${created.name}」`);
      emit('update:open', false);
    }
  } catch (err) {
    errorMessage.value = getErrorText(
      err,
      activeTab.value === 'join' ? '邀请码无效、已过期或已被撤销' : '创建工作区失败',
    );
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <v-modal
    :open="open"
    :title="activeTab === 'join' ? '通过邀请码加入工作区' : '新建协作工作区'"
    width="440px"
    @update:open="emit('update:open', $event)"
  >
    <div class="vs-join-modal">
      <div class="vs-join-modal__tabs">
        <button
          type="button"
          class="vs-join-modal__tab"
          :class="{ 'is-active': activeTab === 'join' }"
          @click="activeTab = 'join'"
        >
          邀请码加入
        </button>
        <button
          type="button"
          class="vs-join-modal__tab"
          :class="{ 'is-active': activeTab === 'create' }"
          @click="activeTab = 'create'"
        >
          新建工作区
        </button>
      </div>

      <p v-if="auth.offlineMode" class="vs-join-modal__warn">
        离线演示模式不支持加入或新建远端工作区，请先登录 Vork Server 账号。
      </p>
      <p v-if="errorMessage" class="vs-join-modal__error">{{ errorMessage }}</p>

      <form v-if="activeTab === 'join'" class="vs-join-modal__form" @submit.prevent="handleSubmit">
        <label class="vs-join-modal__label">输入协作者分享的邀请码</label>
        <v-input
          v-model="inviteCode"
          placeholder="例如：VK-8F2A-9C1E"
          :disabled="auth.offlineMode"
        />
      </form>

      <form v-else class="vs-join-modal__form" @submit.prevent="handleSubmit">
        <label class="vs-join-modal__label">工作区名称</label>
        <v-input
          v-model="workspaceName"
          placeholder="例如：Vork 产品设计空间"
          :disabled="auth.offlineMode"
        />
        <label class="vs-join-modal__label">简介（可选）</label>
        <v-input
          v-model="workspaceDesc"
          placeholder="用于团队文档、规范与实时讨论"
          :disabled="auth.offlineMode"
        />
      </form>
    </div>

    <template #footer>
      <v-button variant="ghost" @click="emit('update:open', false)">取消</v-button>
      <v-button
        variant="primary"
        :loading="loading"
        :disabled="
          auth.offlineMode ||
          (activeTab === 'join' ? !inviteCode.trim() : !workspaceName.trim())
        "
        @click="handleSubmit"
      >
        {{ activeTab === 'join' ? '立即加入' : '创建并进入' }}
      </v-button>
    </template>
  </v-modal>
</template>

<style scoped lang="scss">
@use '@/styles/variables.scss' as *;

.vs-join-modal {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.vs-join-modal__tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  padding: 4px;
  border-radius: $radius-md;
  background: $color-bg-elevated;
}

.vs-join-modal__tab {
  height: 30px;
  border: none;
  border-radius: $radius-sm;
  background: transparent;
  color: $color-text-secondary;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;

  &.is-active {
    background: $color-bg-surface;
    color: $color-text-primary;
    font-weight: 600;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
  }
}

.vs-join-modal__form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vs-join-modal__label {
  font-size: 12.5px;
  font-weight: 600;
  color: $color-text-secondary;
}

.vs-join-modal__warn {
  margin: 0;
  padding: 8px 10px;
  border-radius: $radius-sm;
  background: $color-bg-elevated;
  color: $color-text-secondary;
  font-size: 12px;
}

.vs-join-modal__error {
  margin: 0;
  padding: 8px 10px;
  border-radius: $radius-sm;
  background: rgba(220, 38, 38, 0.08);
  color: #dc2626;
  font-size: 12px;
}
</style>
