import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const defaultProxyTarget = ['http:', '', '127.0.0.1:3000'].join('/');

  return {
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    plugins: [vue()],
    optimizeDeps: {
      exclude: ['vork-ui'],
    },
    server: {
      port: 5178,
      proxy: {
        '/api': {
          target: env.VITE_API_PROXY_TARGET || defaultProxyTarget,
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: 'node',
    },
  };
});
