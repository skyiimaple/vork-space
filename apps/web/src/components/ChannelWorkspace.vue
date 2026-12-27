<script setup lang="ts">
import { computed, ref } from 'vue';
import { VAvatar, VButton, VEmptyState, VIcon, VTextarea } from 'vork-ui';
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

    <div class="vs-channel__messages">
      <v-empty-state
        v-if="messages.length === 0"
        icon="message-square"
        title="暂无讨论消息"
        description="发送第一条消息，所有变更会优先落盘到本地并自动同步到 Vork Server。"
      />
      <div v-for="msg in messages" :key="msg.id" class="vs-channel__msg">
        <v-avatar :name="getMessageAuthor(msg)" size="sm" />
        <div class="vs-channel__msg-body">
          <div class="vs-channel__msg-meta">
            <strong>{{ getMessageAuthor(msg) }}</strong>
            <span>{{ formatTime(msg.createdAt) }}</span>
          </div>
          <p class="vs-channel__msg-text">{{ getMessageBody(msg) }}</p>
        </div>
      </div>
    </div>

    <footer class="vs-channel__composer">
      <v-textarea
        v-model="draft"
        :rows="2"
        placeholder="输入消息，按 ⌘+Enter 或点击发送…"
        @keydown.meta.enter.prevent="handleSend"
        @keydown.ctrl.enter.prevent="handleSend"
      />
      <div class="vs-channel__composer-bar">
        <span>本地优先写入，断网不丢消息</span>
        <v-button variant="primary" size="sm" :disabled="!draft.trim()" @click="handleSend">
          发送消息
        </v-button>
      </div>
    </footer>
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
  gap: 16px;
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
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.vs-channel__msg {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.vs-channel__msg-body {
  flex: 1;
  min-width: 0;
}

.vs-channel__msg-meta {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 4px;

  strong {
    font-size: 13.5px;
    color: $color-text-primary;
  }

  span {
    font-size: 11.5px;
    color: $color-text-muted;
  }
}

.vs-channel__msg-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: $color-text-primary;
  white-space: pre-wrap;
}

.vs-channel__composer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid $color-border-subtle;
}

.vs-channel__composer-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: $color-text-muted;
}
</style>
