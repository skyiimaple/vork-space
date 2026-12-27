<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  VButton,
  VCard,
  VFormField,
  VIcon,
  VInput,
  VThemeToggle,
  VToastHost,
  useToast,
} from 'vork-ui';
import { useAuthStore } from '@/store/auth-store';
import { useSpacePortal } from '@/composables/use-space-portal';
import LoginSpaceBackdrop from '@/components/LoginSpaceBackdrop.vue';

type AuthCardModeType = 'login' | 'register';

interface IApiErrorLike {
  response?: {
    data?: {
      code?: string;
      message?: string;
    };
  };
}

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const toast = useToast();
const portal = useSpacePortal();

function resolvePostLoginPath(): string {
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '';
  return redirect.startsWith('/workspace') ? redirect : '/workspace';
}

const mode = ref<AuthCardModeType>('login');

const username = ref('');
const password = ref('');

const regUsername = ref('');
const regDisplayName = ref('');
const regPassword = ref('');
const regConfirmPassword = ref('');

const spotlightX = ref(50);
const spotlightY = ref(24);
const hoveringCard = ref(false);

const cardShellStyle = computed<Record<string, string>>(() => ({
  '--mx': `${spotlightX.value}%`,
  '--my': `${spotlightY.value}%`,
}));

function handleCardPointerMove(event: PointerEvent): void {
  const target = event.currentTarget as HTMLElement | null;
  if (!target) return;
  const rect = target.getBoundingClientRect();
  const px = (event.clientX - rect.left) / rect.width;
  const py = (event.clientY - rect.top) / rect.height;
  spotlightX.value = Math.max(0, Math.min(100, px * 100));
  spotlightY.value = Math.max(0, Math.min(100, py * 100));
  hoveringCard.value = true;
}

function handleCardPointerLeave(): void {
  hoveringCard.value = false;
}

function switchMode(next: AuthCardModeType): void {
  if (mode.value === next) return;
  mode.value = next;
}

function extractApiError(err: unknown): { code?: string; message?: string } {
  const data = (err as IApiErrorLike)?.response?.data;
  return { code: data?.code, message: data?.message };
}

async function handleLogin(): Promise<void> {
  if (!username.value.trim() || !password.value) {
    toast.warning('请输入用户名和密码');
    return;
  }
  try {
    await auth.login(username.value.trim(), password.value);
    portal.launch({
      userName: auth.user?.displayName || username.value.trim(),
      offlineMode: false,
      onMidpoint: async () => {
        await router.replace(resolvePostLoginPath());
      },
    });
  } catch (err) {
    const { message } = extractApiError(err);
    toast.error(message || '登录失败，请检查账号密码或网络连接');
  }
}

async function handleRegister(): Promise<void> {
  const cleanUser = regUsername.value.trim();
  const cleanName = regDisplayName.value.trim();

  if (!cleanUser || !cleanName || !regPassword.value) {
    toast.warning('请完整填写用户名、昵称和密码');
    return;
  }
  if (!/^[A-Za-z0-9_]{3,32}$/.test(cleanUser)) {
    toast.warning('用户名需为 3~32 位字母、数字或下划线');
    return;
  }
  if (regPassword.value.length < 8) {
    toast.warning('密码长度至少为 8 位');
    return;
  }
  if (regPassword.value !== regConfirmPassword.value) {
    toast.warning('两次输入的密码不一致');
    return;
  }

  try {
    await auth.register({
      username: cleanUser,
      displayName: cleanName,
      password: regPassword.value,
    });
    toast.success('空间账号创建成功，正在进入工作区');
    portal.launch({
      userName: auth.user?.displayName || cleanName,
      offlineMode: false,
      onMidpoint: async () => {
        await router.replace(resolvePostLoginPath());
      },
    });
  } catch (err) {
    const { code, message } = extractApiError(err);
    if (code === 'REGISTRATION_CLOSED') {
      toast.warning(message || '当前暂未开放自助注册，请联系管理员开通空间账号');
    } else {
      toast.error(message || '申请失败，请稍后重试或联系管理员');
    }
  }
}

function handleEnterOffline(): void {
  auth.enterOfflineMode();
  toast.info('已切换至本地离线模式');
  portal.launch({
    userName: auth.user?.displayName,
    offlineMode: true,
    onMidpoint: async () => {
      await router.replace('/workspace');
    },
  });
}
</script>

<template>
  <main class="vs-login">
    <login-space-backdrop />

    <div class="vs-login__theme">
      <v-theme-toggle />
    </div>

    <div class="vs-login__stage" :class="{ 'is-launching': portal.state.active }">
      <div class="vs-login__cube" :class="{ 'is-register': mode === 'register' }">
        <!-- 正面：登录卡片 -->
        <div
          class="vs-login__face vs-login__face--front vs-login__card-shell"
          :class="{
            'is-hovering': hoveringCard && mode === 'login',
            'is-inactive': mode !== 'login',
          }"
          :style="cardShellStyle"
          :aria-hidden="mode !== 'login'"
          @pointermove="handleCardPointerMove"
          @pointerleave="handleCardPointerLeave"
        >
          <div class="vs-login__spotlight" aria-hidden="true" />

          <v-card class="vs-login__card" padding="lg">
            <div class="vs-login__head">
              <div class="vs-login__emblem">
                <span class="vs-login__emblem-orbit" aria-hidden="true" />
                <span class="vs-login__emblem-glow" aria-hidden="true" />
                <v-icon name="brand-vork-space" :size="44" label="Vork Space" />
              </div>

              <div class="vs-login__brand-row">
                <h1 class="vs-login__wordmark">
                  <span class="vs-login__wordmark-main">Vork</span>
                  <span class="vs-login__wordmark-accent">Space</span>
                </h1>
                <span class="vs-login__live-caret" aria-hidden="true">
                  <span class="vs-login__caret-bar" />
                  <span class="vs-login__caret-pill">LIVE</span>
                </span>
              </div>
            </div>

            <form class="vs-login__form" @submit.prevent="handleLogin">
              <v-form-field label="账号">
                <v-input v-model="username" placeholder="输入用户名" autocomplete="username" />
              </v-form-field>

              <v-form-field label="密码">
                <v-input
                  v-model="password"
                  type="password"
                  placeholder="输入登录密码"
                  autocomplete="current-password"
                />
              </v-form-field>

              <div class="vs-login__submit-wrap">
                <v-button type="submit" variant="primary" :loading="auth.loading" block>
                  进入空间
                </v-button>
              </div>
            </form>

            <div class="vs-login__divider">
              <span>或</span>
            </div>

            <div class="vs-login__secondary-actions">
              <v-button variant="outline" block @click="handleEnterOffline">
                本地离线体验
              </v-button>

              <button type="button" class="vs-login__switch-link" @click="switchMode('register')">
                <span>还没有账号？</span>
                <strong>申请空间账号</strong>
                <v-icon name="arrow-right" :size="13" />
              </button>
            </div>
          </v-card>
        </div>

        <!-- 右侧面：申请空间账号卡片 -->
        <div
          class="vs-login__face vs-login__face--right vs-login__card-shell"
          :class="{
            'is-hovering': hoveringCard && mode === 'register',
            'is-inactive': mode !== 'register',
          }"
          :style="cardShellStyle"
          :aria-hidden="mode !== 'register'"
          @pointermove="handleCardPointerMove"
          @pointerleave="handleCardPointerLeave"
        >
          <div class="vs-login__spotlight" aria-hidden="true" />

          <v-card class="vs-login__card" padding="lg">
            <div class="vs-login__reg-head">
              <button
                type="button"
                class="vs-login__back-btn"
                aria-label="返回登录"
                @click="switchMode('login')"
              >
                <v-icon name="arrow-left" :size="15" />
                <span>返回登录</span>
              </button>
              <div class="vs-login__reg-title-row">
                <v-icon name="brand-vork-space" :size="28" label="Vork Space" />
                <h2>申请空间账号</h2>
              </div>
              <p class="vs-login__reg-desc">创建你的协同身份，加入团队文档与实时空间</p>
            </div>

            <form class="vs-login__form" @submit.prevent="handleRegister">
              <v-form-field label="用户名">
                <v-input
                  v-model="regUsername"
                  placeholder="3~32 位字母、数字或下划线"
                  autocomplete="username"
                />
              </v-form-field>

              <v-form-field label="昵称">
                <v-input
                  v-model="regDisplayName"
                  placeholder="在协作光标与文档中显示的名称"
                  autocomplete="nickname"
                />
              </v-form-field>

              <v-form-field label="设置密码">
                <v-input
                  v-model="regPassword"
                  type="password"
                  placeholder="至少 8 位密码"
                  autocomplete="new-password"
                />
              </v-form-field>

              <v-form-field label="确认密码">
                <v-input
                  v-model="regConfirmPassword"
                  type="password"
                  placeholder="再次输入密码"
                  autocomplete="new-password"
                />
              </v-form-field>

              <div class="vs-login__submit-wrap">
                <v-button type="submit" variant="primary" :loading="auth.loading" block>
                  提交申请并进入
                </v-button>
              </div>
            </form>
          </v-card>
        </div>
      </div>
    </div>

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
  overflow: hidden;
  perspective: 1400px;
}

.vs-login__theme {
  position: absolute;
  top: 18px;
  right: 18px;
  z-index: 2;
}

.vs-login__stage {
  --cube-z: 204px;
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 408px;
  perspective: 1400px;
  animation: vsCardStageEnter 0.6s cubic-bezier(0.22, 1, 0.36, 1) both;
  transition:
    transform 0.45s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.4s ease,
    filter 0.4s ease;

  &.is-launching {
    transform: scale(1.12);
    opacity: 0;
    filter: blur(8px);
    pointer-events: none;
  }
}

@media (max-width: 456px) {
  .vs-login__stage {
    --cube-z: calc((100vw - 48px) / 2);
  }
}

.vs-login__cube {
  display: grid;
  align-items: center;
  transform-style: preserve-3d;
  transform: translateZ(calc(var(--cube-z) * -1)) rotateY(0deg);
  transition: transform 0.68s cubic-bezier(0.22, 1, 0.36, 1);

  &.is-register {
    transform: translateZ(calc(var(--cube-z) * -1)) rotateY(-90deg);
  }
}

.vs-login__face {
  grid-area: 1 / 1;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;

  &.is-inactive {
    pointer-events: none;
  }
}

.vs-login__face--front {
  transform: rotateY(0deg) translateZ(var(--cube-z));
}

.vs-login__face--right {
  transform: rotateY(90deg) translateZ(var(--cube-z));
}

.vs-login__card-shell {
  position: relative;
  border-radius: 22px;
  overflow: hidden;
  box-shadow:
    0 14px 40px -12px rgba(28, 25, 23, 0.08),
    0 2px 10px -2px rgba(249, 115, 22, 0.04);
}

.vs-login__spotlight {
  position: absolute;
  inset: 0;
  border-radius: 22px;
  z-index: 2;
  pointer-events: none;
  opacity: 0;
  background: radial-gradient(
    260px circle at var(--mx, 50%) var(--my, 24%),
    rgba(249, 115, 22, 0.09),
    rgba(56, 189, 248, 0.04) 48%,
    transparent 76%
  );
  transition: opacity 0.28s ease;
}

.vs-login__card-shell.is-hovering .vs-login__spotlight {
  opacity: 1;
}

.vs-login__card {
  position: relative;
  z-index: 1;
  width: 100%;
  border-radius: 22px;
  border: 1px solid color-mix(in srgb, var(--vk-border) 52%, transparent);
  background: color-mix(
    in srgb,
    var(--vk-bg-canvas) 44%,
    color-mix(in srgb, var(--vk-bg-surface) 72%, transparent)
  );
  backdrop-filter: blur(22px) saturate(135%);
  -webkit-backdrop-filter: blur(22px) saturate(135%);
  box-shadow:
    0 1px 0 rgba(255, 255, 255, 0.5) inset,
    0 -1px 0 rgba(15, 23, 42, 0.03) inset;
}

.vs-login__head {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  padding-top: 14px;
  margin-bottom: 24px;
}

.vs-login__emblem {
  position: relative;
  width: 66px;
  height: 66px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 4px;
  border-radius: 18px;
  background: color-mix(in srgb, var(--vk-bg-elevated) 82%, transparent);
  border: 1px solid color-mix(in srgb, var(--vk-border) 72%, transparent);
  box-shadow: 0 6px 18px rgba(28, 25, 23, 0.06);
}

.vs-login__emblem-orbit {
  position: absolute;
  inset: -6px;
  border-radius: 22px;
  border: 1px dashed rgba(249, 115, 22, 0.35);
  animation: vsOrbitSpin 16s linear infinite;
}

.vs-login__emblem-glow {
  position: absolute;
  inset: -14px;
  border-radius: 999px;
  background: radial-gradient(
    circle,
    rgba(249, 115, 22, 0.16) 0%,
    rgba(14, 165, 233, 0.08) 52%,
    transparent 74%
  );
  pointer-events: none;
}

.vs-login__brand-row {
  display: inline-flex;
  align-items: flex-start;
  gap: 6px;
}

.vs-login__wordmark {
  margin: 0;
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.15;
}

.vs-login__wordmark-main {
  color: $color-text-primary;
}

.vs-login__wordmark-accent {
  background: linear-gradient(110deg, #f97316 0%, #fb923c 35%, #0ea5e9 72%, #f97316 100%);
  background-size: 220% auto;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: vsWordmarkShimmer 6s linear infinite;
}

.vs-login__live-caret {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-top: 2px;
  animation: vsCaretBob 3.4s ease-in-out infinite;
}

.vs-login__caret-bar {
  width: 2px;
  height: 19px;
  border-radius: 2px;
  background: #f97316;
  animation: vsCaretBlink 1.3s steps(2, start) infinite;
}

.vs-login__caret-pill {
  padding: 1px 6px;
  border-radius: 6px 6px 6px 2px;
  background: linear-gradient(135deg, #f97316, #ea580c);
  color: #ffffff;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  box-shadow: 0 3px 8px rgba(249, 115, 22, 0.26);
}

.vs-login__reg-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 18px;
}

.vs-login__back-btn {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px 4px 4px;
  margin-left: -4px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: $color-text-secondary;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition:
    color 0.2s ease,
    background-color 0.2s ease;

  &:hover {
    color: $color-text-primary;
    background: color-mix(in srgb, var(--vk-bg-hover) 80%, transparent);
  }
}

.vs-login__reg-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 2px;

  h2 {
    margin: 0;
    font-size: 21px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: $color-text-primary;
  }
}

.vs-login__reg-desc {
  margin: 0;
  font-size: 12.5px;
  color: $color-text-secondary;
}

.vs-login__form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.vs-login__submit-wrap {
  position: relative;
  overflow: hidden;
  border-radius: 10px;
  margin-top: 2px;

  &::after {
    content: '';
    position: absolute;
    top: 0;
    left: -120%;
    width: 65%;
    height: 100%;
    background: linear-gradient(
      105deg,
      transparent 0%,
      rgba(255, 255, 255, 0.24) 50%,
      transparent 100%
    );
    pointer-events: none;
    transition: left 0.55s ease;
  }

  &:hover::after {
    left: 135%;
  }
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
    background: color-mix(in srgb, var(--vk-border-subtle) 80%, transparent);
  }
}

.vs-login__secondary-actions {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.vs-login__switch-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 100%;
  padding: 6px 8px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: $color-text-secondary;
  font-size: 12.5px;
  cursor: pointer;
  transition:
    color 0.2s ease,
    background-color 0.2s ease;

  strong {
    font-weight: 600;
    color: var(--vk-accent, #f97316);
  }

  &:hover {
    background: color-mix(in srgb, var(--vk-bg-hover) 72%, transparent);
    color: $color-text-primary;
  }
}

@keyframes vsCardStageEnter {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes vsOrbitSpin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes vsWordmarkShimmer {
  to {
    background-position: 220% center;
  }
}

@keyframes vsCaretBlink {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.25;
  }
}

@keyframes vsCaretBob {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-2px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .vs-login__stage,
  .vs-login__emblem-orbit,
  .vs-login__wordmark-accent,
  .vs-login__live-caret,
  .vs-login__caret-bar {
    animation: none;
  }

  .vs-login__cube {
    transition: none;
  }
}
</style>
