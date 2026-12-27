# vork-space

Local-First 实时协同工作区，采用 **Vue 3 + `vork-ui` + Tiptap + Yjs**，后端直接复用 **`vork-server` `SpaceModule`**。

## 仓库结构

| 目录 | 包名 | 职责 |
| --- | --- | --- |
| `packages/core` | `@vork-stack/space-core` | 统一 Node/Workspace/Mutation/Sync 类型、Zod Schema 与目录树/面包屑工具 |
| `packages/crdt` | `@vork-stack/space-crdt` | Yjs `Y.Doc` 会话管理与 `Uint8Array <-> Base64` 增量编解码 |
| `packages/client` | `@vork-stack/space-client` | IndexedDB 本地存储、离线 Mutation 队列、游标增量同步与 Vork Server HTTP/SSE 传输层 |
| `packages/editor` | `@vork-stack/space-editor` | Tiptap Vue 3 无头编辑器 + Yjs 协同 + `vork-ui` 浮动气泡栏与 `/` 斜杠命令菜单 |
| `apps/web` | `@vork-stack/space-web` | 主前端应用（`VAppShell` 壳层、右键目录树、面包屑、在线协作者、文档与频道视图） |

## 本地开发

```bash
pnpm install
pnpm dev          # 启动前端开发服务器，默认端口 5178，自动代理 /api -> vork-server(3000)
pnpm typecheck
pnpm lint
pnpm build
```
