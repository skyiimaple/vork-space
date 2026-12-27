<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  VAiActionBar,
  VAiBubble,
  VAiComposer,
  VAiMessageList,
  VAvatar,
  VEmptyState,
  VIcon,
} from 'vork-ui';
import type { INodeRecord } from '@vork-stack/space-core';
import { useAuthStore } from '@/store/auth-store';
import { useWorkspaceStore } from '@/store/workspace-store';

export interface IChannelWorkspaceProps {
  node: INodeRecord;
}

const props = defineProps<IChannelWorkspaceProps>();
const auth = useAuthStore();
const workspaceStore = useWorkspaceStore();
const draft = ref('');

const messages = computed<INodeRecord[]>(() =>
  workspaceStore.nodes
    .filter((n) => n.parentId === props.node.id && n.type === 'message')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
);

const topic = computed<string>(() =>
  typeof props.node.attributes.topic === 'string'
    ? props.node.attributes.topic
    : '统一 Node 模型驱动的实时频道讨论',
);

async function handleSend(): Promise<void> {
  const body = draft.value.trim();
  if (!body) return;
  draft.value = '';
  await workspaceStore.createNode({
    parentId: props.node.id,
    type: 'message',
    title: '',
    attributes: {
      body,
      authorName: auth.user?.displayName || '本地协作者',
    },
  });
}

function getMessageAuthor(msg: INodeRecord): string {
  return typeof msg.attributes.authorName === 'string' ? msg.attributes.authorName : '成员';
}

function getMessageBody(msg: INodeRecord): string {
  return typeof msg.attributes.body === 'string' ? msg.attributes.body : msg.title;
}

function isAssistantMessage(msg: INodeRecord): boolean {
  const author = getMessageAuthor(msg);
  return author === 'Vork 助手' || msg.attributes.isSystem === true;
}

function isOwnMessage(msg: INodeRecord): boolean {
  if (isAssistantMessage(msg)) return false;
  if (auth.user?.id && msg.createdBy === auth.user.id) return true;
  const selfName = auth.user?.displayName;
  return Boolean(selfName && getMessageAuthor(msg) === selfName);
}

function getMessageColor(msg: INodeRecord): string | undefined {
  const member = workspaceStore.members.find((m) => m.userId === msg.createdBy);
  return member?.color;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}
</script>

<template>
  <section class="vs-channel">
    <header class="vs-channel__head">
      <div class="vs-channel__title">
        <v-icon name="message-square" :size="18" />
        <h1>{{ node.title }}</h1>
      </div>
      <p class="vs-channel__topic">{{ topic }}</p>
    </header>

    <v-ai-message-list class="vs-channel__messages" :scroll-trigger="messages.length" :gap="10">
      <v-empty-state
        v-if="messages.length === 0"
        icon="message-square"
        title="暂无讨论消息"
        description="发送第一条消息，所有变更会优先落盘到本地并自动云端同步。"
      />
      <div
        v-for="msg in messages"
        :key="msg.id"
        class="vs-channel__msg"
        :class="{ 'vs-channel__msg--member': !isAssistantMessage(msg) }"
      >
        <v-ai-bubble
          :role="isOwnMessage(msg) ? 'user' : 'assistant'"
          :name="getMessageAuthor(msg)"
          :avatar-icon="isAssistantMessage(msg) ? 'bot' : undefined"
          :content="getMessageBody(msg)"
          :timestamp="formatTime(msg.createdAt)"
          :align="isOwnMessage(msg) ? 'right' : 'left'"
        >
          <template v-if="!isAssistantMessage(msg)" #avatar>
            <v-avatar
              :name="getMessageAuthor(msg)"
              :color="getMessageColor(msg)"
              :size="32"
              shape="rounded"
            />
          </template>
          <template #header>
            <span class="vk-ai-bubble__name">{{ getMessageAuthor(msg) }}</span>
            <span class="vk-ai-bubble__time">{{ formatTime(msg.createdAt) }}</span>
            <span class="vs-channel__msg-actions">
              <v-ai-action-bar
                :copy-text="getMessageBody(msg)"
                :show-copy="true"
                :show-regenerate="false"
                :show-feedback="false"
              />
            </span>
          </template>
        </v-ai-bubble>
      </div>
    </v-ai-message-list>

    <footer v-if="workspaceStore.canEdit" class="vs-channel__composer">
      <v-ai-composer
        v-model="draft"
        placeholder="输入消息，按 Enter 发送（Shift+Enter 换行），断网不丢消息…"
        send-label="发送消息"
        :rows="2"
        :submit-on-enter="true"
        @submit="handleSend"
      />
    </footer>
    <footer v-else class="vs-channel__readonly">当前工作区为仅浏览权限，暂不可发送消息。</footer>
  </section>
</template>

<style scoped lang="scss">
@use '@/styles/variables.scss' as *;

.vs-channel {
  display: flex;
  flex-direction: column;
  height: 100%;
  max-width: 860px;
  margin: 0 auto;
  padding: 20px 24px;
  gap: 14px;
}

.vs-channel__head {
  padding-bottom: 12px;
  border-bottom: 1px solid $color-border-subtle;
}

.vs-channel__title {
  display: flex;
  align-items: center;
  gap: 8px;
  color: $color-text-primary;

  h1 {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
  }
}

.vs-channel__topic {
  margin: 6px 0 0;
  font-size: 13px;
  color: $color-text-muted;
}

.vs-channel__messages {
  flex: 1;
  min-height: 0;
}

.vs-channel__msg--member {
  :deep(.vk-ai-bubble__avatar) {
    border: none;
    background: transparent;
    padding: 0;
  }
}

.vs-channel__msg {
  &:hover .vs-channel__msg-actions {
    opacity: 1;
    pointer-events: auto;
  }
}

.vs-channel__msg-actions {
  display: inline-flex;
  align-items: center;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.14s ease;

  :deep(.vk-ai-actions) {
    gap: 2px;
  }

  :deep(.vk-ai-actions__btn) {
    height: 20px;
    padding: 0 5px;
    font-size: 11px;
  }
}

.vs-channel__composer {
  padding-top: 8px;
}

.vs-channel__readonly {
  padding: 12px 14px;
  border-top: 1px solid $color-border-subtle;
  border-radius: $radius-md;
  background: $color-bg-elevated;
  font-size: 12.5px;
  color: $color-text-muted;
  text-align: center;
}
</style>
