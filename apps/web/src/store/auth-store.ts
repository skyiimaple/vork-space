import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { fetchCurrentUser, loginVork, registerVork, type IVorkUser } from '@/api/vork-auth';
import { SPACE_STORAGE_KEYS } from '@/constants/space-constants';

const DEMO_USER: IVorkUser = {
  id: 1,
  username: 'local-member',
  displayName: '本地协作者',
  role: 'OWNER',
  email: null,
};

function readSessionValue(key: string): string | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(readSessionValue(SPACE_STORAGE_KEYS.sessionToken));
  const offlineMode = ref<boolean>(readSessionValue(SPACE_STORAGE_KEYS.offlineMode) === '1');
  const user = ref<IVorkUser | null>(offlineMode.value ? DEMO_USER : null);
  const loading = ref(false);

  const isAuthenticated = computed<boolean>(() => Boolean(token.value) || offlineMode.value);

  async function hydrateSession(): Promise<void> {
    if (offlineMode.value) {
      user.value = DEMO_USER;
      return;
    }
    if (!token.value) return;
    try {
      user.value = await fetchCurrentUser(token.value);
    } catch {
      logout();
    }
  }

  async function login(username: string, password: string): Promise<void> {
    loading.value = true;
    try {
      const result = await loginVork(username, password);
      token.value = result.token;
      user.value = result.user;
      offlineMode.value = false;
      sessionStorage.setItem(SPACE_STORAGE_KEYS.sessionToken, result.token);
      sessionStorage.removeItem(SPACE_STORAGE_KEYS.offlineMode);
    } finally {
      loading.value = false;
    }
  }

  async function register(input: {
    username: string;
    displayName: string;
    password: string;
  }): Promise<void> {
    loading.value = true;
    try {
      await registerVork(input);
      const result = await loginVork(input.username, input.password);
      token.value = result.token;
      user.value = result.user;
      offlineMode.value = false;
      sessionStorage.setItem(SPACE_STORAGE_KEYS.sessionToken, result.token);
      sessionStorage.removeItem(SPACE_STORAGE_KEYS.offlineMode);
    } finally {
      loading.value = false;
    }
  }

  function enterOfflineMode(): void {
    offlineMode.value = true;
    token.value = null;
    user.value = DEMO_USER;
    sessionStorage.setItem(SPACE_STORAGE_KEYS.offlineMode, '1');
    sessionStorage.removeItem(SPACE_STORAGE_KEYS.sessionToken);
  }

  function logout(): void {
    token.value = null;
    user.value = null;
    offlineMode.value = false;
    sessionStorage.removeItem(SPACE_STORAGE_KEYS.sessionToken);
    sessionStorage.removeItem(SPACE_STORAGE_KEYS.offlineMode);
  }

  return {
    token,
    user,
    offlineMode,
    loading,
    isAuthenticated,
    hydrateSession,
    login,
    register,
    enterOfflineMode,
    logout,
  };
});
