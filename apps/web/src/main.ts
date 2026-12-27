import { createApp } from 'vue';
import { createPinia } from 'pinia';
import 'vork-ui/style.css';
import '@/styles/index.scss';
import { registerSpaceEditorIcons } from '@vork-stack/space-editor';
import App from './App.vue';
import { router } from './router';

registerSpaceEditorIcons();

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount('#app');
