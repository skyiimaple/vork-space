import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { loadRemoteIcons } from 'vork-ui';
import 'vork-ui/style.css';
import '@/styles/index.scss';
import { registerSpaceEditorIcons } from '@vork-stack/space-editor';
import App from './App.vue';
import { router } from './router';

registerSpaceEditorIcons();

const rawAssetsBase = import.meta.env.VITE_ASSETS_BASE_URL;
const assetsBase = (rawAssetsBase === undefined ? 'https://image.vorkweb.cn' : rawAssetsBase)
  .trim()
  .replace(/\/+$/, '');
if (assetsBase && assetsBase !== 'off') {
  void loadRemoteIcons(`${assetsBase}/icons/manifest.json`).catch(() => {});
}

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount('#app');
