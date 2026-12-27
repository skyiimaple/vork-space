<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { VButton, VCard, VFormField, VIcon, VInput, VThemeToggle, VToastHost, useToast } from 'vork-ui';
import { useAuthStore } from '@/store/auth-store';

const router = useRouter();
const auth = useAuthStore();
const toast = useToast();

const username = ref('');
const password = ref('');
const errorText = ref('');

async function handleLogin(): Promise<void> {
  if (!username.value.trim() || !password.value) {
    errorText.value = '请输入用户名和密码';
    return;
  }
  errorText.value = '';
  try {
    await auth.login(username.value.trim(), password.value);
    toast.success('登录成功，正在连接工作区');
    await router.replace('/workspace');
  } catch {
    errorText.value = '登录失败，请检查账号密码或确认 Vork Server 服务已启动';
  }
}

async function handleEnterOffline(): Promise<void> {
  auth.enterOfflineMode();
  toast.info('已进入本地优先离线模式');
  await router.replace('/workspace');
}
</script>

<template>
  <main class="vs-login">
    <div class="vs-login__theme">
      <v-theme-toggle />
    </div>

    <v-card class="vs-login__card" padding="lg">
      <div class="vs-login__head">
        <v-icon name="brand-vork" :size="32" />
        <h1>Vork Space</h1>
        <p>基于 Vue 3 + vork-ui + Tiptap + Yjs 的本地优先协作空间</p>
      </div>

      <form class="vs-login__form" @submit.prevent="handleLogin">
        <v-form-field label="Vork Server 账号">
          <v-input v-model="username" placeholder="输入 Vork Server 用户名" autocomplete="username" />
        </v-form-field>

        <v-form-field label="密码">
          <v-input
            v-model="password"
            type="password"
            placeholder="输入登录密码"
            autocomplete="current-password"
          />
        </v-form-field>

        <p v-if="errorText" class="vs-login__error" role="alert">{{ errorText }}</p>

        <v-button type="submit" variant="primary" :loading="auth.loading" block>
          登录并同步 Vork Server
        </v-button>
      </form>

      <div class="vs-login__divider">
        <span>或</span>
      </div>

      <v-button variant="outline" block @click="handleEnterOffline">
        本地优先离线体验（无需启动后端）
      </v-button>
    </v-card>

    <v-toast-host />
  </main>
</template>

<style scoped lang="scss">
@use '@/styles/variables.scss' as *;

.vs-login {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: $color-bg-canvas;
  position: relative;
}

.vs-login__theme {
  position: absolute;
  top: 18px;
  right: 18px;
}

.vs-login__card {
  width: 100%;
  max-width: 400px;
}

.vs-login__head {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
  margin-bottom: 22px;

  h1 {
    margin: 0;
    font-size: 22px;
    font-weight: 700;
    color: $color-text-primary;
  }

  p {
    margin: 0;
    font-size: 13px;
    color: $color-text-secondary;
  }
}

.vs-login__form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.vs-login__error {
  margin: 0;
  font-size: 12.5px;
  color: var(--vk-danger);
}

.vs-login__divider {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 16px 0;
  font-size: 12px;
  color: $color-text-muted;

  &::before,
  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: $color-border-subtle;
  }
}
</style>
