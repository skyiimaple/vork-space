<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  VAiActionBar,
  VAiBubble,
  VAiComposer,
  VAiConversations,
  VAiMessageList,
  VAiModelPicker,
  VAiPrompts,
  VAvatar,
  VBadge,
  VIcon,
  type VAiAttachment,
  type VAiConversationItem,
  type VAiModelOption,
  type VAiPromptItem,
} from 'vork-ui';
import { useAuthStore } from '@/store/auth-store';
import { useWorkspaceStore } from '@/store/workspace-store';

interface ILocalAiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  model?: string;
}

interface ILocalAiSession {
  id: string;
  title: string;
  updatedAt: string;
  pinned?: boolean;
  messages: ILocalAiMessage[];
}

const auth = useAuthStore();
const workspaceStore = useWorkspaceStore();

const storageKey = computed(() => `vork-space:private-ai:${auth.user?.id ?? 'local'}`);

const models: VAiModelOption[] = [
  { id: 'vork-assistant', label: 'Vork 协作助手', provider: 'Vork', tags: ['默认'] },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', provider: 'Google', tags: ['长上下文'] },
  { id: 'claude-3.7-sonnet', label: 'Claude 3.7 Sonnet', provider: 'Anthropic', tags: ['写作'] },
];

const starterPrompts: VAiPromptItem[] = [
  {
    id: 'p-doc',
    label: '梳理当前空间文档结构',
    description: '基于你当前工作区的页面目录给出整理建议',
    icon: 'file-text',
  },
  {
    id: 'p-plugin',
    label: '生成一个 HTML 插件示例',
    description: '输出可直接上传到 VorkHub 的自包含 HTML 卡片源码',
    icon: 'code',
  },
  {
    id: 'p-meeting',
    label: '起草周会纪要模板',
    description: '快速生成包含目标、进展与待办项的会议模板',
    icon: 'list',
  },
];

const selectedModel = ref('vork-assistant');
const draft = ref('');
const attachments = ref<VAiAttachment[]>([]);
const sessions = ref<ILocalAiSession[]>([]);
const activeSessionId = ref<string>('');

function loadSessions(): void {
  try {
    const raw = localStorage.getItem(storageKey.value);
    const parsed = raw ? (JSON.parse(raw) as ILocalAiSession[]) : [];
    if (Array.isArray(parsed) && parsed.length > 0) {
      sessions.value = parsed;
      activeSessionId.value = parsed[0]!.id;
      return;
    }
  } catch {
    // ignore storage errors
  }
  const initial: ILocalAiSession = {
    id: `conv_${Date.now().toString(36)}`,
    title: '新对话',
    updatedAt: '刚刚',
    messages: [],
  };
  sessions.value = [initial];
  activeSessionId.value = initial.id;
}

function persistSessions(): void {
  try {
    localStorage.setItem(storageKey.value, JSON.stringify(sessions.value));
  } catch {
    // ignore storage quota errors
  }
}

watch(storageKey, () => loadSessions(), { immediate: true });

const activeSession = computed<ILocalAiSession | null>(
  () => sessions.value.find((s) => s.id === activeSessionId.value) ?? sessions.value[0] ?? null,
);

const conversationItems = computed<VAiConversationItem[]>(() =>
  sessions.value.map((s) => ({
    id: s.id,
    title: s.title,
    preview: s.messages[s.messages.length - 1]?.content.slice(0, 36) || '点击开始私有对话',
    updatedAt: s.updatedAt,
    pinned: s.pinned,
  })),
);

function formatNow(): string {
  return new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

function buildLocalReply(userText: string): string {
  const lower = userText.toLowerCase();
  if (lower.includes('html') || lower.includes('插件')) {
    return [
      '下面是一份可直接保存为 `.html` 并上传到 **VorkHub 插件库** 的自包含倒计时卡片示例：',
      '',
      '```html',
      '<!DOCTYPE html>',
      '<html lang="zh-CN"><head><meta charset="utf-8"><style>',
      'body{margin:0;padding:16px;font-family:-apple-system,sans-serif;background:#faf7f2;color:#1f2328}',
      '.card{background:#fff;border:1px solid #e6dfd5;border-radius:12px;padding:16px}',
      '.num{font-size:28px;font-weight:700;color:#d97706;margin:8px 0}',
      '</style></head><body><div class="card"><div>里程碑倒计时</div><div class="num" id="t">--</div></div>',
      '<script>document.getElementById("t").textContent=new Date().toLocaleString("zh-CN");<\/script>',
      '</body></html>',
      '```',
      '',
      '点击左侧「插件库」上传后，在文档里输入 `/` 即可插入预览。',
    ].join('\n');
  }
  if (lower.includes('目录') || lower.includes('文档') || lower.includes('空间')) {
    const pages = workspaceStore.nodes
      .filter((n) => n.type === 'page')
      .map((n) => n.title || '未命名');
    const summary = pages.length
      ? pages
          .slice(0, 6)
          .map((t) => `- ${t}`)
          .join('\n')
      : '- 当前空间暂未创建文档页面';
    return `当前工作区「${workspaceStore.activeWorkspace?.name ?? 'Vork Space'}」下共有 ${pages.length} 篇文档：\n${summary}\n\n这段对话仅保存在你自己的浏览器本地，空间内其他协作者不可见。`;
  }
  return `已收到你的私有消息（模型：${selectedModel.value}）。\n\n当前为本地私有助手会话（仅你可见，不同步到协同工作区）。你可以先用这里整理思路、生成 HTML 插件代码或起草文档，后续接入远端模型 API 即可直接获得实时流式回复。`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function handleSelectFiles(files: File[]): void {
  const next: VAiAttachment[] = files.map((file, idx) => ({
    id: `att_${Date.now().toString(36)}_${idx}`,
    name: file.name,
    meta: formatFileSize(file.size),
    icon: file.type.startsWith('image/') ? 'image' : 'paperclip',
  }));
  attachments.value = [...attachments.value, ...next];
}

function handleRemoveAttachment(id: string): void {
  attachments.value = attachments.value.filter((item) => item.id !== id);
}

function handleSend(text?: string): void {
  const rawText = (text ?? draft.value).trim();
  const attachedFiles = attachments.value;
  const current = activeSession.value;
  if ((!rawText && attachedFiles.length === 0) || !current) return;
  const attachmentNote = attachedFiles.length
    ? `[附件: ${attachedFiles.map((f) => f.name).join('、')}]`
    : '';
  const content = [attachmentNote, rawText].filter(Boolean).join('\n');
  draft.value = '';
  attachments.value = [];
  const time = formatNow();
  if (current.messages.length === 0) {
    current.title = (rawText || attachedFiles[0]?.name || '新对话').slice(0, 18);
  }
  current.messages.push({
    id: `m_${Date.now().toString(36)}_u`,
    role: 'user',
    content,
    timestamp: time,
  });
  current.messages.push({
    id: `m_${Date.now().toString(36)}_a`,
    role: 'assistant',
    content: buildLocalReply(content),
    timestamp: time,
    model: selectedModel.value,
  });
  current.updatedAt = time;
  persistSessions();
}

function handleCreateSession(): void {
  const created: ILocalAiSession = {
    id: `conv_${Date.now().toString(36)}`,
    title: '新对话',
    updatedAt: '刚刚',
    messages: [],
  };
  sessions.value = [created, ...sessions.value];
  activeSessionId.value = created.id;
  persistSessions();
}

function handleDeleteSession(item: VAiConversationItem): void {
  sessions.value = sessions.value.filter((s) => s.id !== item.id);
  if (sessions.value.length === 0) {
    handleCreateSession();
    return;
  }
  if (activeSessionId.value === item.id) {
    activeSessionId.value = sessions.value[0]!.id;
  }
  persistSessions();
}

function handlePinSession(item: VAiConversationItem): void {
  sessions.value = sessions.value.map((s) => (s.id === item.id ? { ...s, pinned: !s.pinned } : s));
  persistSessions();
}

function handleSelectPrompt(item: VAiPromptItem): void {
  handleSend(item.prompt ?? item.label);
}
</script>

<template>
  <section class="vs-ai">
    <aside class="vs-ai__aside">
      <v-ai-conversations
        :items="conversationItems"
        :active-id="activeSession?.id"
        create-text="新建私有对话"
        :pinnable="true"
        @select="(item) => (activeSessionId = item.id)"
        @create="handleCreateSession"
        @delete="handleDeleteSession"
        @pin="handlePinSession"
      />
    </aside>

    <div class="vs-ai__main">
      <header class="vs-ai__head">
        <div class="vs-ai__title">
          <v-icon name="bot" :size="18" />
          <h1>AI 助手</h1>
          <v-badge tone="accent" dot>仅自己可见</v-badge>
        </div>
      </header>

      <v-ai-message-list
        class="vs-ai__messages"
        :scroll-trigger="activeSession?.messages.length ?? 0"
        :gap="14"
      >
        <div v-if="!activeSession || activeSession.messages.length === 0" class="vs-ai__welcome">
          <div class="vs-ai__welcome-title">你的个人私有 AI 助手</div>
          <p class="vs-ai__welcome-sub">
            会话仅保存在当前账号的本地浏览器中，不会同步给工作区其他成员。
          </p>
          <v-ai-prompts
            :items="starterPrompts"
            title="试试这样问"
            layout="grid"
            @select="handleSelectPrompt"
          />
        </div>

        <template v-else>
          <div
            v-for="msg in activeSession.messages"
            :key="msg.id"
            class="vs-ai__msg"
            :class="{ 'vs-ai__msg--user': msg.role === 'user' }"
          >
            <v-ai-bubble
              :role="msg.role"
              :variant="msg.role === 'assistant' ? 'borderless' : 'card'"
              :name="msg.role === 'user' ? auth.user?.displayName || '我' : 'Vork AI'"
              :avatar-icon="msg.role === 'assistant' ? 'bot' : undefined"
              :content="msg.content"
              :timestamp="msg.timestamp"
              :align="msg.role === 'user' ? 'right' : 'left'"
            >
              <template v-if="msg.role === 'user'" #avatar>
                <v-avatar
                  :name="auth.user?.displayName || '我'"
                  :color="workspaceStore.currentUserColor"
                  :size="32"
                  shape="rounded"
                />
              </template>
            </v-ai-bubble>
            <div v-if="msg.role === 'assistant'" class="vs-ai__msg-bar">
              <v-ai-action-bar
                :copy-text="msg.content"
                :show-copy="true"
                :show-regenerate="false"
                :show-feedback="false"
                :model="msg.model"
              />
            </div>
          </div>
        </template>
      </v-ai-message-list>

      <footer class="vs-ai__composer">
        <v-ai-composer
          v-model="draft"
          placeholder="向你的私有 AI 助手提问，按 Enter 发送…"
          send-label="发送"
          :attachments="attachments"
          :show-upload="true"
          :submit-on-enter="true"
          @select-files="handleSelectFiles"
          @remove-attachment="handleRemoveAttachment"
          @submit="() => handleSend()"
        >
          <template #toolbar-left>
            <v-ai-model-picker v-model="selectedModel" :models="models" size="sm" variant="ghost" />
          </template>
        </v-ai-composer>
      </footer>
    </div>
  </section>
</template>

<style scoped lang="scss">
@use '@/styles/variables.scss' as *;

.vs-ai {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  height: 100%;
  min-height: 0;
}

.vs-ai__aside {
  border-right: 1px solid $color-border-subtle;
  padding: 12px 10px;
  overflow-y: auto;
  background: $color-bg-elevated;
}

.vs-ai__main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  max-width: 860px;
  width: 100%;
  margin: 0 auto;
  padding: 18px 24px 20px;
  gap: 14px;
}

.vs-ai__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid $color-border-subtle;
}

.vs-ai__title {
  display: flex;
  align-items: center;
  gap: 8px;
  color: $color-text-primary;

  h1 {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
  }
}

.vs-ai__messages {
  flex: 1;
  min-height: 0;
}

.vs-ai__welcome {
  margin: auto 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vs-ai__welcome-title {
  font-size: 20px;
  font-weight: 700;
  color: $color-text-primary;
}

.vs-ai__welcome-sub {
  margin: 0 0 8px;
  font-size: 13px;
  color: $color-text-muted;
}

.vs-ai__msg {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.vs-ai__msg--user {
  :deep(.vk-ai-bubble__avatar) {
    border: none;
    background: transparent;
    padding: 0;
  }
}

.vs-ai__msg-bar {
  padding-left: 40px;
}

.vs-ai__composer {
  padding-top: 8px;
}

@media (max-width: 820px) {
  .vs-ai {
    grid-template-columns: 1fr;
  }

  .vs-ai__aside {
    display: none;
  }
}
</style>
