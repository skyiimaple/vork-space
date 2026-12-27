<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue';
import { VIcon } from 'vork-ui';
import { useSpacePortal } from '@/composables/use-space-portal';

const portal = useSpacePortal();

interface IWarpRay {
  id: number;
  angle: number;
  length: number;
  delay: string;
  tone: 'accent' | 'cyan' | 'neutral';
}

interface IPortalSpark {
  id: number;
  x2: number;
  y2: number;
  r: number;
  delay: string;
  tone: 'accent' | 'cyan';
}

const warpRays: IWarpRay[] = Array.from({ length: 28 }, (_, index) => {
  const angle = (index * 360) / 28 + (index % 2 === 0 ? 3 : -3);
  const length = 280 + (index % 4) * 105;
  return {
    id: index,
    angle,
    length,
    delay: `${((index * 0.06) % 1.05).toFixed(2)}s`,
    tone: index % 4 === 0 ? 'accent' : index % 4 === 2 ? 'cyan' : 'neutral',
  };
});

const portalSparks: IPortalSpark[] = Array.from({ length: 18 }, (_, index) => {
  const rad = ((index * 20 + 9) * Math.PI) / 180;
  const dist = 360 + (index % 3) * 145;
  return {
    id: index,
    x2: Math.round(640 + Math.cos(rad) * dist),
    y2: Math.round(360 + Math.sin(rad) * dist),
    r: index % 3 === 0 ? 3.2 : 2.1,
    delay: `${((index * 0.08) % 1.15).toFixed(2)}s`,
    tone: index % 2 === 0 ? 'accent' : 'cyan',
  };
});

const welcomeHeadline = computed<string>(() => {
  if (portal.state.userName && !portal.state.offlineMode) {
    return `欢迎来到 Vork Space，${portal.state.userName}`;
  }
  return '欢迎来到 Vork Space';
});

const welcomeSubtitle = computed<string>(() =>
  portal.state.offlineMode
    ? '本地优先的协同文档与团队空间已就绪，离线也能流畅创作'
    : '本地优先的多人实时协同空间已连接，灵感与光标即时同步',
);

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && portal.state.active) {
    portal.skip();
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <teleport to="body">
    <transition name="vs-portal-fade">
      <div
        v-if="portal.state.active"
        class="vs-portal"
        :class="[`is-${portal.state.phase}`, { 'is-first-visit': portal.state.isFirstVisit }]"
        role="status"
        aria-live="polite"
      >
        <svg
          class="vs-portal__svg"
          viewBox="0 0 1280 720"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="vsPortalBg" cx="50%" cy="50%" r="72%">
              <stop offset="0%" stop-color="#1e293b" />
              <stop offset="42%" stop-color="#0f172a" />
              <stop offset="100%" stop-color="#060911" />
            </radialGradient>

            <radialGradient id="vsPortalCoreGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fb923c" stop-opacity="0.34" />
              <stop offset="45%" stop-color="#38bdf8" stop-opacity="0.16" />
              <stop offset="100%" stop-color="#0f172a" stop-opacity="0" />
            </radialGradient>

            <filter id="vsPortalBlur" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="18" />
            </filter>
          </defs>

          <rect width="1280" height="720" fill="url(#vsPortalBg)" />

          <!-- 静态中心柔光核心 -->
          <circle
            class="vs-portal__core-glow"
            cx="640"
            cy="360"
            r="250"
            fill="url(#vsPortalCoreGlow)"
            filter="url(#vsPortalBlur)"
          />

          <!-- 透视径向光束速度线 -->
          <g class="vs-portal__rays" transform="translate(640 360)">
            <g v-for="ray in warpRays" :key="ray.id" :transform="`rotate(${ray.angle})`">
              <line
                class="vs-portal__ray"
                :class="`is-${ray.tone}`"
                x1="56"
                y1="0"
                :x2="ray.length"
                y2="0"
                :style="{ animationDelay: ray.delay }"
              />
            </g>
          </g>

          <!-- 穿越星尘粒子 -->
          <g class="vs-portal__sparks">
            <circle
              v-for="spark in portalSparks"
              :key="spark.id"
              class="vs-portal__spark"
              :class="`is-${spark.tone}`"
              cx="640"
              cy="360"
              :r="spark.r"
              :style="{
                '--tx': `${spark.x2 - 640}px`,
                '--ty': `${spark.y2 - 360}px`,
                animationDelay: spark.delay,
              }"
            />
          </g>
        </svg>

        <!-- 中心品牌与欢迎词层 -->
        <div class="vs-portal__content">
          <div class="vs-portal__emblem">
            <v-icon name="brand-vork-space" :size="52" label="Vork Space" />
          </div>

          <template v-if="portal.state.isFirstVisit">
            <span class="vs-portal__eyebrow">WELCOME TO VORK SPACE</span>
            <h1 class="vs-portal__title">{{ welcomeHeadline }}</h1>
            <p class="vs-portal__subtitle">{{ welcomeSubtitle }}</p>
            <div class="vs-portal__steps">
              <span class="is-done">连接空间节点</span>
              <span class="vs-portal__step-dot" />
              <span :class="{ 'is-done': portal.state.phase !== 'entering' }">唤醒本地存储</span>
              <span class="vs-portal__step-dot" />
              <span :class="{ 'is-done': portal.state.phase === 'exiting' }">展开工作区</span>
            </div>
          </template>

          <template v-else>
            <p class="vs-portal__warp-label">正在穿越至协同空间…</p>
          </template>
        </div>

        <button type="button" class="vs-portal__skip" @click="portal.skip()">跳过动画 · Esc</button>
      </div>
    </transition>
  </teleport>
</template>

<style scoped lang="scss">
.vs-portal {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: #060911;
  color: #f8fafc;
  user-select: none;

  &.is-exiting {
    animation: vsPortalExit 0.42s cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }
}

.vs-portal__svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.vs-portal__core-glow {
  opacity: 0.72;
}

.vs-portal__ray {
  stroke-linecap: round;
  stroke-width: 1.5;
  stroke-dasharray: 48 320;
  stroke-dashoffset: 368;
  opacity: 0;
  animation: vsWarpRay 1.05s linear infinite;

  &.is-accent {
    stroke: rgba(251, 146, 60, 0.76);
  }

  &.is-cyan {
    stroke: rgba(56, 189, 248, 0.72);
  }

  &.is-neutral {
    stroke: rgba(226, 232, 240, 0.36);
  }
}

.vs-portal__spark {
  opacity: 0;
  animation: vsPortalSpark 1.15s cubic-bezier(0.25, 0.1, 0.25, 1) infinite;

  &.is-accent {
    fill: #fb923c;
  }

  &.is-cyan {
    fill: #38bdf8;
  }
}

.vs-portal__content {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  max-width: 560px;
  padding: 0 28px;
  animation: vsContentEnter 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.vs-portal__emblem {
  position: relative;
  width: 82px;
  height: 82px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 20px;
  border-radius: 22px;
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(248, 250, 252, 0.14);
  backdrop-filter: blur(12px);
}

.vs-portal__eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.24em;
  color: #fb923c;
  margin-bottom: 10px;
  animation: vsTextRise 0.55s 0.14s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.vs-portal__title {
  margin: 0;
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.25;
  background: linear-gradient(135deg, #ffffff 0%, #e2e8f0 55%, #fed7aa 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: vsTextRise 0.6s 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.vs-portal__subtitle {
  margin: 12px 0 0;
  font-size: 14.5px;
  line-height: 1.65;
  color: rgba(226, 232, 240, 0.82);
  animation: vsTextRise 0.6s 0.32s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.vs-portal__steps {
  margin-top: 24px;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.64);
  border: 1px solid rgba(148, 163, 184, 0.2);
  font-size: 12px;
  color: rgba(148, 163, 184, 0.82);
  animation: vsTextRise 0.6s 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;

  span.is-done {
    color: #f8fafc;
  }
}

.vs-portal__step-dot {
  width: 4px;
  height: 4px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.5);
}

.vs-portal__warp-label {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0.08em;
  color: rgba(226, 232, 240, 0.86);
}

.vs-portal__skip {
  position: absolute;
  bottom: 24px;
  right: 28px;
  z-index: 3;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.26);
  background: rgba(15, 23, 42, 0.54);
  color: rgba(203, 213, 225, 0.78);
  font-size: 12px;
  cursor: pointer;
  backdrop-filter: blur(8px);
  transition:
    color 0.2s ease,
    border-color 0.2s ease,
    background-color 0.2s ease;

  &:hover {
    color: #ffffff;
    border-color: rgba(248, 250, 252, 0.45);
    background: rgba(30, 41, 59, 0.78);
  }
}

.vs-portal-fade-enter-active {
  transition: opacity 0.24s ease;
}

.vs-portal-fade-leave-active {
  transition: opacity 0.3s ease;
}

.vs-portal-fade-enter-from,
.vs-portal-fade-leave-to {
  opacity: 0;
}

@keyframes vsWarpRay {
  0% {
    opacity: 0;
    stroke-dashoffset: 368;
  }
  18% {
    opacity: 0.85;
  }
  100% {
    opacity: 0;
    stroke-dashoffset: -120;
  }
}

@keyframes vsPortalSpark {
  0% {
    opacity: 0;
    transform: translate(0, 0) scale(0.2);
  }
  20% {
    opacity: 0.9;
  }
  100% {
    opacity: 0;
    transform: translate(var(--tx), var(--ty)) scale(1.6);
  }
}

@keyframes vsContentEnter {
  from {
    opacity: 0;
    transform: scale(0.94);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes vsTextRise {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes vsPortalExit {
  0% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .vs-portal__ray,
  .vs-portal__spark {
    animation: none;
    opacity: 0.28;
  }
}
</style>
