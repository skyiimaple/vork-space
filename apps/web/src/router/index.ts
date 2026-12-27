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
      path: '/workspace/:workspaceId?/:nodeId?',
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
    const redirect = to.fullPath.startsWith('/workspace') ? to.fullPath : undefined;
    return {
      name: 'login',
      query: redirect && redirect !== '/workspace' ? { redirect } : undefined,
    };
  }
  if (to.name === 'login' && auth.isAuthenticated) {
    const redirect = typeof to.query.redirect === 'string' ? to.query.redirect : '';
    if (redirect.startsWith('/workspace')) {
      return redirect;
    }
    return { name: 'workspace' };
  }
  return true;
});
