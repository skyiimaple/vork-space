import { reactive } from 'vue';
import { SPACE_STORAGE_KEYS } from '@/constants/space-constants';

export type SpacePortalPhaseType = 'idle' | 'entering' | 'welcome' | 'exiting';

export interface ISpacePortalState {
  active: boolean;
  phase: SpacePortalPhaseType;
  isFirstVisit: boolean;
  userName: string;
  offlineMode: boolean;
}

export interface ISpacePortalLaunchOptions {
  userName?: string;
  offlineMode?: boolean;
  onMidpoint?: () => Promise<void> | void;
}

const state = reactive<ISpacePortalState>({
  active: false,
  phase: 'idle',
  isFirstVisit: false,
  userName: '',
  offlineMode: false,
});

let timers: ReturnType<typeof setTimeout>[] = [];
let pendingMidpoint: (() => Promise<void> | void) | null = null;
let midpointExecuted = false;

function clearTimers(): void {
  for (const timer of timers) {
    clearTimeout(timer);
  }
  timers = [];
}

function readHasWelcomed(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(SPACE_STORAGE_KEYS.welcomed) === '1';
  } catch {
    return false;
  }
}

function markWelcomed(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SPACE_STORAGE_KEYS.welcomed, '1');
  } catch {
    // 忽略隐私模式或存储受限错误
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

async function runMidpointOnce(): Promise<void> {
  if (midpointExecuted || !pendingMidpoint) return;
  midpointExecuted = true;
  const fn = pendingMidpoint;
  pendingMidpoint = null;
  await fn();
}

function schedule(delayMs: number, callback: () => void): void {
  timers.push(setTimeout(callback, delayMs));
}

function finishExit(): void {
  state.phase = 'exiting';
  schedule(460, () => {
    state.active = false;
    state.phase = 'idle';
    clearTimers();
  });
}

function launch(options: ISpacePortalLaunchOptions = {}): void {
  clearTimers();

  const firstVisit = !readHasWelcomed();
  state.isFirstVisit = firstVisit;
  state.userName = options.userName?.trim() || '';
  state.offlineMode = Boolean(options.offlineMode);
  state.active = true;
  state.phase = 'entering';

  pendingMidpoint = options.onMidpoint ?? null;
  midpointExecuted = false;

  if (firstVisit) {
    markWelcomed();
  }

  if (prefersReducedMotion()) {
    schedule(140, () => {
      void runMidpointOnce();
    });
    schedule(firstVisit ? 1400 : 380, () => {
      finishExit();
    });
    return;
  }

  // 在隧道高速穿越中段切换路由，让工作区在幕后完成挂载与初始化
  schedule(640, () => {
    void runMidpointOnce();
    if (firstVisit) {
      state.phase = 'welcome';
    }
  });

  // 初次进入停留展示欢迎词，再次进入则快速穿越展开工作区
  const exitAtMs = firstVisit ? 2500 : 1080;
  schedule(exitAtMs, () => {
    finishExit();
  });
}

function skip(): void {
  if (!state.active) return;
  clearTimers();
  void runMidpointOnce();
  finishExit();
}

export function useSpacePortal(): {
  state: ISpacePortalState;
  launch: (options?: ISpacePortalLaunchOptions) => void;
  skip: () => void;
} {
  return {
    state,
    launch,
    skip,
  };
}
