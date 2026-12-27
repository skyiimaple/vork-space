# vork-space

Local-First 实时协同工作区（pnpm Monorepo），采用 **Vue 3 + `vork-ui` + Tiptap + Yjs**，后端直接复用 **`vork-server` `SpaceModule`**。

- **运行要求**：Node.js >= 22.12.0 / pnpm `10.33.3`

## 核心功能

- **本地优先协同文档**：基于 Tiptap 与 Yjs 实现离线可编辑、0ms 乐观写、IndexedDB 本地持久化与断线自愈同步；内置浮动气泡菜单、`/` 斜杠命令、表格工具栏与自定义插件/容器/组件节点视图。
- **实时在线态与光标**：通过 Awareness 旁路与 SSE 房间推送在线协作者与实时光标位置，支持文档导出。
- **工作区与协作视图**：包含目录树侧栏、顶栏面包屑、文档工作区、频道工作区、AI 助手工作区，以及成员邀请/角色管理与插件管理弹窗。
- **防回环增量同步**：离线 Mutation 队列幂等批提交，配合 SSE 唤醒与双游标增量拉取（Yjs `REMOTE_ORIGIN` 防止回环广播）。

## 架构与目录结构

![vork-space 架构图](./docs/architecture.svg)

| 目录              | 包名                       | 职责                                                                                          |
| ----------------- | -------------------------- | --------------------------------------------------------------------------------------------- |
| `packages/core`   | `@vork-stack/space-core`   | 统一 Node / Workspace / Mutation / Sync 类型、Zod Schema 与目录树/面包屑工具                  |
| `packages/crdt`   | `@vork-stack/space-crdt`   | Yjs `Y.Doc` 会话管理与 `Uint8Array <-> Base64` 增量编解码                                     |
| `packages/client` | `@vork-stack/space-client` | IndexedDB 本地存储、离线 Mutation 队列、游标增量同步与 `vork-server` HTTP/SSE 传输层          |
| `packages/editor` | `@vork-stack/space-editor` | Tiptap Vue 3 无头编辑器 + Yjs 协同 + `vork-ui` 浮动气泡栏、`/` 斜杠菜单、表格工具栏与节点扩展 |
| `apps/web`        | `@vork-stack/space-web`    | 主前端应用（`VAppShell` 壳层、目录树、文档/频道/AI 助手视图、成员与插件管理弹窗）             |

## 数据流与同步机制

### 4 幕动态分镜解说

循环演示（每幕 6 秒，共 24 秒）冷启动快照与断线自愈、0ms 乐观写与幂等批提交、SSE 唤醒 + 双游标增量拉取（Yjs `REMOTE_ORIGIN` 防回环），以及 Awareness 在线态/协同光标纯内存旁路。

![Vork Space 数据流与同步机制动态分幕解说](./docs/data-flow-sync-animated.svg)

### 静态全景流程图

完整展示 UI 与协同编辑层、`SpaceSyncEngine` / IndexedDB、`VorkSpaceTransport` 协议层及 `vork-server` `SpaceModule`（PostgreSQL + 内存 SSE 房间）之间的四条核心数据通路。

![Vork Space 数据走向与 Local-First 同步机制流程图](./docs/data-flow-sync.svg)

## 技术栈

- **框架 / 运行时**：Vue 3、Vue Router 4、Pinia 3、TypeScript ~5.9
- **协同与编辑**：Tiptap、Yjs、IndexedDB
- **UI 与通信**：`vork-ui`、Axios、DOMPurify、SCSS
- **工程化与测试**：pnpm Workspace、Vite 7、ESLint 9、Prettier 3、Vitest 3、`vue-tsc`

## 快速开始

### 1. 安装依赖

```bash
pnpm install
```

### 2. 配置代理（可选）

开发服务器（[`apps/web/vite.config.ts`](./apps/web/vite.config.ts)）默认监听 `127.0.0.1:5178`，并将 `/api` 代理到 `http://127.0.0.1:3000`。可通过环境变量覆盖：

| 变量名                  | 说明                                          | 必填 | 默认值                  |
| ----------------------- | --------------------------------------------- | ---- | ----------------------- |
| `VITE_API_PROXY_TARGET` | 本地开发代理 `/api` 的目标 `vork-server` 地址 | 否   | `http://127.0.0.1:3000` |

### 3. 启动开发

```bash
pnpm dev
```

## 常用脚本

| 命令                | 说明                                                       |
| ------------------- | ---------------------------------------------------------- |
| `pnpm dev`          | 启动 `@vork-stack/space-web` 开发服务器（默认端口 `5178`） |
| `pnpm build`        | 构建 `@vork-stack/space-web` 生产产物                      |
| `pnpm typecheck`    | 递归运行全部子包的 TypeScript / Vue 类型检查               |
| `pnpm lint`         | 运行 `@vork-stack/space-web` ESLint 检查                   |
| `pnpm test`         | 递归运行工作区测试                                         |
| `pnpm format`       | Prettier 自动格式化                                        |
| `pnpm format:check` | Prettier 格式检查                                          |

## 部署说明

- 前端构建产物为 `@vork-stack/space-web` 输出的静态资源，生产环境需将 `/api` 同源反代至 `vork-server` 的 `SpaceModule` 接口（含 SSE 长连接支持，避免缓冲响应）。

## 关联项目

- `vork-server`：提供 `SpaceModule` 协同存储、幂等同步与 SSE 实时推送
- `vork-ui`：共享 Vue 3 组件库（从 npm 安装 `^1.1.5`）
