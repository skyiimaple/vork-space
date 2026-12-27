import type { NodeKindType } from '@vork-stack/space-core';

export const SPACE_STORAGE_KEYS = {
  sidebarCollapsed: 'vork-space:sidebar',
  sessionToken: 'vork-space:session-token',
  sessionUser: 'vork-space:session-user',
  offlineMode: 'vork-space:offline-mode',
  welcomed: 'vork-space:welcomed',
} as const;

export const NODE_KIND_LABELS: Record<NodeKindType, string> = {
  space: '空间',
  page: '文档页面',
  channel: '讨论频道',
  message: '消息',
  database: '多维表',
  record: '记录',
  file: '文件',
};

export const OFFLINE_DEMO_WORKSPACE_ID = 'ws_local_demo';
