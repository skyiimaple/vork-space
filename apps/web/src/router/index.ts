import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/store/auth-store';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/pages/auth/LoginPage.vue'),
      meta: { public: true },
    },
    {
      path: '/workspace',
      name: 'workspace',
      component: () => import('@/pages/workspace/WorkspacePage.vue'),
    },
    {
      path: '/',
      redirect: '/workspace',
    },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (auth.token && !auth.user) {
    await auth.hydrateSession();
  }
  if (!to.meta.public && !auth.isAuthenticated) {
    return { name: 'login' };
  }
  if (to.name === 'login' && auth.isAuthenticated) {
    return { name: 'workspace' };
  }
  return true;
});
