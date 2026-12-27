<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';

interface ISvgPoint {
  x: number;
  y: number;
}

interface IAnchorNode {
  id: string;
  x: number;
  y: number;
  tone: 'accent' | 'info';
}

interface ISynapseLink {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  opacity: number;
  tone: 'accent' | 'info';
}

interface IPulseRipple {
  id: number;
  x: number;
  y: number;
}

const ANCHOR_NODES: IAnchorNode[] = [
  { id: 'hex-left', x: 234, y: 269, tone: 'accent' },
  { id: 'hex-right', x: 1182, y: 202, tone: 'info' },
  { id: 'card-left', x: 218, y: 641, tone: 'accent' },
  { id: 'card-right', x: 1221, y: 633, tone: 'info' },
];

const SYNAPSE_RADIUS = 520;

const svgRef = ref<SVGSVGElement | null>(null);
const pointerActive = ref(false);
const pointerSvg = ref<ISvgPoint>({ x: 720, y: 450 });
const ripples = ref<IPulseRipple[]>([]);

let targetSvg: ISvgPoint = { x: 720, y: 450 };
let rafId: number | null = null;
let reducedMotion = false;
let rippleSeq = 0;
const rippleTimers = new Set<ReturnType<typeof setTimeout>>();

function clientToSvgPoint(clientX: number, clientY: number): ISvgPoint {
  const svg = svgRef.value;
  if (svg) {
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const transformed = pt.matrixTransform(ctm.inverse());
      return { x: transformed.x, y: transformed.y };
    }
  }
  const w = window.innerWidth || 1440;
  const h = window.innerHeight || 900;
  return {
    x: (clientX / w) * 1440,
    y: (clientY / h) * 900,
  };
}

function tick(): void {
  const lerp = 0.14;
  const nextX = pointerSvg.value.x + (targetSvg.x - pointerSvg.value.x) * lerp;
  const nextY = pointerSvg.value.y + (targetSvg.y - pointerSvg.value.y) * lerp;

  pointerSvg.value = { x: nextX, y: nextY };

  const settled = Math.abs(targetSvg.x - nextX) < 0.25 && Math.abs(targetSvg.y - nextY) < 0.25;

  if (!settled) {
    rafId = requestAnimationFrame(tick);
  } else {
    rafId = null;
  }
}

function ensureAnimationLoop(): void {
  if (reducedMotion || rafId !== null) return;
  rafId = requestAnimationFrame(tick);
}

function handlePointerMove(event: PointerEvent): void {
  if (reducedMotion) return;
  pointerActive.value = true;
  targetSvg = clientToSvgPoint(event.clientX, event.clientY);
  ensureAnimationLoop();
}

function handlePointerLeave(): void {
  pointerActive.value = false;
}

function handlePointerDown(event: PointerEvent): void {
  if (reducedMotion) return;
  const pt = clientToSvgPoint(event.clientX, event.clientY);
  const id = ++rippleSeq;
  ripples.value = [...ripples.value.slice(-4), { id, x: pt.x, y: pt.y }];
  const timer = setTimeout(() => {
    ripples.value = ripples.value.filter((item) => item.id !== id);
    rippleTimers.delete(timer);
  }, 900);
  rippleTimers.add(timer);
}

const synapseLinks = computed<ISynapseLink[]>(() => {
  if (!pointerActive.value || reducedMotion) return [];
  const px = pointerSvg.value.x;
  const py = pointerSvg.value.y;

  const links: ISynapseLink[] = [];
  for (const node of ANCHOR_NODES) {
    const dist = Math.hypot(px - node.x, py - node.y);
    if (dist < SYNAPSE_RADIUS) {
      const strength = 1 - dist / SYNAPSE_RADIUS;
      links.push({
        id: node.id,
        x1: px,
        y1: py,
        x2: node.x,
        y2: node.y,
        opacity: Number((strength * 0.58).toFixed(3)),
        tone: node.tone,
      });
    }
  }
  return links;
});

onMounted(() => {
  if (typeof window === 'undefined') return;
  reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  window.addEventListener('pointerdown', handlePointerDown, { passive: true });
  document.documentElement.addEventListener('pointerleave', handlePointerLeave);
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerdown', handlePointerDown);
    document.documentElement.removeEventListener('pointerleave', handlePointerLeave);
  }
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  for (const timer of rippleTimers) {
    clearTimeout(timer);
  }
  rippleTimers.clear();
});
</script>

<template>
  <div class="vs-backdrop" aria-hidden="true">
    <svg
      ref="svgRef"
      class="vs-backdrop__svg"
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <!-- 微距点阵画布纹理 -->
        <pattern id="vsGridDots" width="36" height="36" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.1" fill="var(--vk-text-muted, #94a3b8)" fill-opacity="0.22" />
        </pattern>

        <!-- 左上暖橙环境光 -->
        <radialGradient id="vsGlowAccent" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="var(--vk-accent, #f97316)" stop-opacity="0.18" />
          <stop offset="60%" stop-color="var(--vk-accent, #f97316)" stop-opacity="0.05" />
          <stop offset="100%" stop-color="var(--vk-accent, #f97316)" stop-opacity="0" />
        </radialGradient>

        <!-- 右下天蓝协作光 -->
        <radialGradient id="vsGlowInfo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="var(--vk-info, #0284c7)" stop-opacity="0.16" />
          <stop offset="60%" stop-color="var(--vk-info, #0284c7)" stop-opacity="0.04" />
          <stop offset="100%" stop-color="var(--vk-info, #0284c7)" stop-opacity="0" />
        </radialGradient>

        <!-- 鼠标跟随磁场光晕 -->
        <radialGradient id="vsGlowPointer" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="var(--vk-accent, #f97316)" stop-opacity="0.2" />
          <stop offset="45%" stop-color="var(--vk-info, #0284c7)" stop-opacity="0.09" />
          <stop offset="100%" stop-color="var(--vk-info, #0284c7)" stop-opacity="0" />
        </radialGradient>

        <!-- 中心协作流光渐变 -->
        <linearGradient id="vsStreamGradA" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="var(--vk-accent, #f97316)" stop-opacity="0.1" />
          <stop offset="50%" stop-color="var(--vk-accent, #f97316)" stop-opacity="0.55" />
          <stop offset="100%" stop-color="var(--vk-info, #0284c7)" stop-opacity="0.1" />
        </linearGradient>

        <linearGradient id="vsStreamGradB" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="var(--vk-info, #0284c7)" stop-opacity="0.08" />
          <stop offset="50%" stop-color="var(--vk-info, #0284c7)" stop-opacity="0.5" />
          <stop offset="100%" stop-color="var(--vk-accent, #f97316)" stop-opacity="0.1" />
        </linearGradient>
      </defs>

      <!-- 点阵底层 -->
      <rect width="1440" height="900" fill="url(#vsGridDots)" />

      <!-- 呼吸环境光晕 -->
      <g>
        <circle class="vs-glow vs-glow--a" cx="260" cy="210" r="360" fill="url(#vsGlowAccent)" />
        <circle class="vs-glow vs-glow--b" cx="1190" cy="700" r="390" fill="url(#vsGlowInfo)" />
      </g>

      <!-- 鼠标跟随磁场与节点磁吸连线 -->
      <g class="vs-pointer-layer" :class="{ 'is-active': pointerActive }">
        <circle :cx="pointerSvg.x" :cy="pointerSvg.y" r="230" fill="url(#vsGlowPointer)" />

        <!-- 靠近空间节点时自动建立协同连线 -->
        <g v-for="link in synapseLinks" :key="link.id">
          <line
            class="vs-synapse-line"
            :x1="link.x1"
            :y1="link.y1"
            :x2="link.x2"
            :y2="link.y2"
            :stroke="
              link.tone === 'accent' ? 'var(--vk-accent, #f97316)' : 'var(--vk-info, #0284c7)'
            "
            :stroke-opacity="link.opacity"
            stroke-width="1.35"
            stroke-dasharray="5 6"
            stroke-linecap="round"
          />
          <circle
            :cx="link.x2"
            :cy="link.y2"
            r="9"
            :stroke="
              link.tone === 'accent' ? 'var(--vk-accent, #f97316)' : 'var(--vk-info, #0284c7)'
            "
            :stroke-opacity="link.opacity"
            stroke-width="1.3"
            fill="none"
          />
        </g>

        <!-- 鼠标空间定位环 -->
        <g :transform="`translate(${pointerSvg.x.toFixed(1)} ${pointerSvg.y.toFixed(1)})`">
          <circle
            r="16"
            stroke="var(--vk-accent, #f97316)"
            stroke-opacity="0.28"
            stroke-width="1.1"
            stroke-dasharray="4 4"
          />
          <circle r="3" fill="var(--vk-accent, #f97316)" fill-opacity="0.55" />
        </g>
      </g>

      <!-- 点击触发的空间涟漪 -->
      <g
        v-for="ripple in ripples"
        :key="ripple.id"
        :transform="`translate(${ripple.x} ${ripple.y})`"
      >
        <circle
          class="vs-click-ripple"
          r="14"
          stroke="var(--vk-accent, #f97316)"
          stroke-width="1.6"
          fill="none"
        />
        <circle
          class="vs-click-ripple vs-click-ripple--outer"
          r="10"
          stroke="var(--vk-info, #0284c7)"
          stroke-width="1.1"
          fill="none"
        />
      </g>

      <!-- 空间同步轨道（底线 + 流动虚线） -->
      <g class="vs-streams">
        <path
          d="M-60 260 C 260 150, 420 420, 720 350 C 1020 280, 1180 140, 1500 240"
          stroke="var(--vk-border, #cbd5e1)"
          stroke-opacity="0.45"
          stroke-width="1.2"
        />
        <path
          class="vs-stream-flow vs-stream-flow--a"
          d="M-60 260 C 260 150, 420 420, 720 350 C 1020 280, 1180 140, 1500 240"
          stroke="url(#vsStreamGradA)"
          stroke-width="2"
          stroke-linecap="round"
        />

        <path
          d="M-40 670 C 280 560, 460 760, 740 640 C 1020 520, 1200 720, 1500 610"
          stroke="var(--vk-border, #cbd5e1)"
          stroke-opacity="0.4"
          stroke-width="1.2"
        />
        <path
          class="vs-stream-flow vs-stream-flow--b"
          d="M-40 670 C 280 560, 460 760, 740 640 C 1020 520, 1200 720, 1500 610"
          stroke="url(#vsStreamGradB)"
          stroke-width="2"
          stroke-linecap="round"
        />
      </g>

      <!-- 悬浮立体空间 -->
      <g>
        <!-- 左侧悬浮立体空间 -->
        <g class="vs-float vs-float--slow">
          <g transform="translate(150 185)">
            <path
              d="M84 0L156.7 42V126L84 168L11.3 126V42L84 0Z"
              fill="var(--vk-bg-surface, #ffffff)"
              fill-opacity="0.42"
              stroke="var(--vk-accent, #f97316)"
              stroke-opacity="0.32"
              stroke-width="1.4"
              stroke-linejoin="round"
            />
            <path
              d="M84 0V84M11.3 42L84 84M156.7 42L84 84"
              stroke="var(--vk-accent, #f97316)"
              stroke-opacity="0.16"
              stroke-width="1.1"
            />
            <circle class="vs-node-pulse" cx="84" cy="84" r="5" fill="var(--vk-accent, #f97316)" />
            <circle
              class="vs-node-ring"
              cx="84"
              cy="84"
              r="12"
              stroke="var(--vk-accent, #f97316)"
              stroke-width="1.2"
            />
          </g>
        </g>

        <!-- 右上悬浮立体空间 -->
        <g class="vs-float vs-float--medium">
          <g transform="translate(1110 130)">
            <path
              d="M72 0L134.4 36V108L72 144L9.6 108V36L72 0Z"
              fill="var(--vk-bg-surface, #ffffff)"
              fill-opacity="0.38"
              stroke="var(--vk-info, #0284c7)"
              stroke-opacity="0.32"
              stroke-width="1.4"
              stroke-linejoin="round"
            />
            <path
              d="M72 0V72M9.6 36L72 72M134.4 36L72 72"
              stroke="var(--vk-info, #0284c7)"
              stroke-opacity="0.16"
              stroke-width="1.1"
            />
            <circle
              class="vs-node-pulse vs-node-pulse--delay"
              cx="72"
              cy="72"
              r="4.5"
              fill="var(--vk-info, #0284c7)"
            />
          </g>
        </g>
      </g>

      <!-- 悬浮文档与频道卡片 -->
      <g>
        <!-- 左下迷你协同文档卡片 -->
        <g class="vs-float vs-float--card-left">
          <g transform="translate(120 585)">
            <rect
              width="196"
              height="112"
              rx="14"
              fill="var(--vk-bg-surface, #ffffff)"
              fill-opacity="0.58"
              stroke="var(--vk-border, #cbd5e1)"
              stroke-opacity="0.7"
              stroke-width="1.2"
            />
            <circle cx="22" cy="24" r="5" fill="var(--vk-accent, #f97316)" fill-opacity="0.85" />
            <rect
              x="36"
              y="20"
              width="76"
              height="8"
              rx="4"
              fill="var(--vk-text-muted, #94a3b8)"
              fill-opacity="0.35"
            />
            <rect
              x="18"
              y="46"
              width="152"
              height="7"
              rx="3.5"
              fill="var(--vk-text-muted, #94a3b8)"
              fill-opacity="0.22"
            />
            <rect
              x="18"
              y="63"
              width="124"
              height="7"
              rx="3.5"
              fill="var(--vk-text-muted, #94a3b8)"
              fill-opacity="0.18"
            />
            <rect
              x="18"
              y="80"
              width="88"
              height="7"
              rx="3.5"
              fill="var(--vk-accent, #f97316)"
              fill-opacity="0.26"
            />
          </g>
        </g>

        <!-- 右下迷你频道消息卡片 -->
        <g class="vs-float vs-float--card-right">
          <g transform="translate(1118 575)">
            <rect
              width="206"
              height="116"
              rx="14"
              fill="var(--vk-bg-surface, #ffffff)"
              fill-opacity="0.58"
              stroke="var(--vk-border, #cbd5e1)"
              stroke-opacity="0.7"
              stroke-width="1.2"
            />
            <circle
              cx="26"
              cy="30"
              r="8"
              fill="var(--vk-info, #0284c7)"
              fill-opacity="0.22"
              stroke="var(--vk-info, #0284c7)"
              stroke-width="1.2"
            />
            <rect
              x="44"
              y="22"
              width="110"
              height="7"
              rx="3.5"
              fill="var(--vk-text-muted, #94a3b8)"
              fill-opacity="0.3"
            />
            <rect
              x="44"
              y="35"
              width="78"
              height="6"
              rx="3"
              fill="var(--vk-text-muted, #94a3b8)"
              fill-opacity="0.18"
            />
            <circle
              cx="26"
              cy="76"
              r="8"
              fill="var(--vk-accent, #f97316)"
              fill-opacity="0.22"
              stroke="var(--vk-accent, #f97316)"
              stroke-width="1.2"
            />
            <rect
              x="44"
              y="68"
              width="134"
              height="7"
              rx="3.5"
              fill="var(--vk-text-muted, #94a3b8)"
              fill-opacity="0.28"
            />
            <rect
              x="44"
              y="81"
              width="96"
              height="6"
              rx="3"
              fill="var(--vk-info, #0284c7)"
              fill-opacity="0.24"
            />
          </g>
        </g>
      </g>

      <!-- 实时游动协作者光标 -->
      <g>
        <!-- 实时游动协作者光标 1（暖橙） -->
        <g class="vs-cursor vs-cursor--a">
          <g transform="translate(338 418)">
            <path
              d="M0 0L4.8 16.4L8.6 10.6L15.2 9.2L0 0Z"
              fill="var(--vk-accent, #f97316)"
              stroke="var(--vk-bg-surface, #ffffff)"
              stroke-width="1.3"
              stroke-linejoin="round"
            />
            <rect x="13" y="12" width="54" height="22" rx="11" fill="var(--vk-accent, #f97316)" />
            <text
              x="40"
              y="26.5"
              text-anchor="middle"
              fill="#ffffff"
              font-size="11"
              font-weight="600"
              font-family="var(--vk-font-sans, sans-serif)"
            >
              产品设计
            </text>
          </g>
        </g>

        <!-- 实时游动协作者光标 2（天蓝） -->
        <g class="vs-cursor vs-cursor--b">
          <g transform="translate(1038 356)">
            <path
              d="M0 0L4.8 16.4L8.6 10.6L15.2 9.2L0 0Z"
              fill="var(--vk-info, #0284c7)"
              stroke="var(--vk-bg-surface, #ffffff)"
              stroke-width="1.3"
              stroke-linejoin="round"
            />
            <rect x="13" y="12" width="54" height="22" rx="11" fill="var(--vk-info, #0284c7)" />
            <text
              x="40"
              y="26.5"
              text-anchor="middle"
              fill="#ffffff"
              font-size="11"
              font-weight="600"
              font-family="var(--vk-font-sans, sans-serif)"
            >
              实时同步
            </text>
          </g>
        </g>

        <!-- 实时游动协作者光标 3（翡翠绿） -->
        <g class="vs-cursor vs-cursor--c">
          <g transform="translate(996 670)">
            <path
              d="M0 0L4.8 16.4L8.6 10.6L15.2 9.2L0 0Z"
              fill="var(--vk-success, #059669)"
              stroke="var(--vk-bg-surface, #ffffff)"
              stroke-width="1.3"
              stroke-linejoin="round"
            />
            <rect x="13" y="12" width="54" height="22" rx="11" fill="var(--vk-success, #059669)" />
            <text
              x="40"
              y="26.5"
              text-anchor="middle"
              fill="#ffffff"
              font-size="11"
              font-weight="600"
              font-family="var(--vk-font-sans, sans-serif)"
            >
              协作编辑
            </text>
          </g>
        </g>
      </g>
    </svg>
  </div>
</template>

<style scoped lang="scss">
.vs-backdrop {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
}

.vs-backdrop__svg {
  width: 100%;
  height: 100%;
  display: block;
}

.vs-pointer-layer {
  opacity: 0;
  transition: opacity 0.35s ease;

  &.is-active {
    opacity: 1;
  }
}

.vs-synapse-line {
  animation: vsSynapseFlow 2.4s linear infinite;
}

.vs-click-ripple {
  transform-box: fill-box;
  transform-origin: center;
  animation: vsClickRipple 0.85s cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
}

.vs-click-ripple--outer {
  animation-delay: 0.1s;
}

.vs-glow--a {
  transform-origin: 260px 210px;
  animation: vsGlowDrift 14s ease-in-out infinite;
}

.vs-glow--b {
  transform-origin: 1190px 700px;
  animation: vsGlowDrift 17s ease-in-out 2s infinite reverse;
}

.vs-stream-flow {
  stroke-dasharray: 28 190;
}

.vs-stream-flow--a {
  animation: vsStreamRun 9s linear infinite;
}

.vs-stream-flow--b {
  stroke-dasharray: 22 210;
  animation: vsStreamRun 11.5s linear infinite reverse;
}

.vs-float--slow {
  animation: vsFloatY 10s ease-in-out infinite;
}

.vs-float--medium {
  animation: vsFloatY 12s ease-in-out 1.8s infinite reverse;
}

.vs-float--card-left {
  animation: vsFloatCard 11s ease-in-out 0.6s infinite;
}

.vs-float--card-right {
  animation: vsFloatCard 13s ease-in-out 2.2s infinite reverse;
}

.vs-node-pulse {
  transform-box: fill-box;
  transform-origin: center;
  animation: vsNodeBeat 3s ease-in-out infinite;
}

.vs-node-pulse--delay {
  animation-delay: 1.2s;
}

.vs-node-ring {
  transform-box: fill-box;
  transform-origin: center;
  animation: vsNodeRipple 3s ease-out infinite;
}

.vs-cursor--a {
  animation: vsCursorRoamA 13s ease-in-out infinite;
}

.vs-cursor--b {
  animation: vsCursorRoamB 15s ease-in-out 1.5s infinite;
}

.vs-cursor--c {
  animation: vsCursorRoamC 14s ease-in-out 3s infinite;
}

@keyframes vsSynapseFlow {
  to {
    stroke-dashoffset: -44;
  }
}

@keyframes vsClickRipple {
  0% {
    opacity: 0.72;
    transform: scale(0.4);
  }
  100% {
    opacity: 0;
    transform: scale(5.2);
  }
}

@keyframes vsGlowDrift {
  0%,
  100% {
    transform: translate(0, 0) scale(1);
    opacity: 0.9;
  }
  50% {
    transform: translate(26px, -18px) scale(1.08);
    opacity: 1;
  }
}

@keyframes vsStreamRun {
  to {
    stroke-dashoffset: -436;
  }
}

@keyframes vsFloatY {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-14px);
  }
}

@keyframes vsFloatCard {
  0%,
  100% {
    transform: translate(0, 0);
  }
  50% {
    transform: translate(6px, -10px);
  }
}

@keyframes vsNodeBeat {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.22);
  }
}

@keyframes vsNodeRipple {
  0% {
    transform: scale(0.55);
    opacity: 0.7;
  }
  100% {
    transform: scale(1.85);
    opacity: 0;
  }
}

@keyframes vsCursorRoamA {
  0%,
  100% {
    transform: translate(0, 0);
  }
  30% {
    transform: translate(42px, -28px);
  }
  65% {
    transform: translate(18px, 24px);
  }
}

@keyframes vsCursorRoamB {
  0%,
  100% {
    transform: translate(0, 0);
  }
  35% {
    transform: translate(-38px, 22px);
  }
  70% {
    transform: translate(24px, -18px);
  }
}

@keyframes vsCursorRoamC {
  0%,
  100% {
    transform: translate(0, 0);
  }
  40% {
    transform: translate(32px, -24px);
  }
  75% {
    transform: translate(-22px, -10px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .vs-pointer-layer,
  .vs-click-ripple {
    display: none;
  }

  .vs-glow--a,
  .vs-glow--b,
  .vs-stream-flow--a,
  .vs-stream-flow--b,
  .vs-float--slow,
  .vs-float--medium,
  .vs-float--card-left,
  .vs-float--card-right,
  .vs-node-pulse,
  .vs-node-ring,
  .vs-cursor--a,
  .vs-cursor--b,
  .vs-cursor--c {
    animation: none;
  }
}
</style>
