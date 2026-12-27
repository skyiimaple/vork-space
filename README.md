<div align="center">

# vork-space

Local-First 实时协同工作区 · Vue 3 + `vork-ui` + Tiptap + Yjs

[快速上手](#快速上手) · [数据流与架构](#架构与同步机制) · [License](./LICENSE)

<br />

<img alt="vork-space 架构图" src="./docs/architecture.svg" width="100%" />

<sub>pnpm Monorepo · 0ms 乐观写、IndexedDB 本地持久化与 SSE 实时增量同步</sub>

</div>

<br />

## 核心特性

- **本地优先协同文档**：基于 Tiptap 与 Yjs 实现离线可编辑、0ms 乐观写、IndexedDB 本地持久化与断线自愈同步；内置浮动气泡菜单、`/` 斜杠命令、表格工具栏与自定义插件/容器/组件节点视图。
- **实时在线态与协同光标**：通过 Awareness 旁路与 SSE 房间实时广播在线成员与光标位置，支持文档多格式导出。
- **多形态工作区视图**：覆盖目录树侧栏、顶栏面包屑、文档工作区、频道工作区、AI 助手工作区，以及成员邀请/角色管理与插件管理弹窗。
- **防回环增量同步**：离线 Mutation 队列幂等批提交，配合 SSE 唤醒与双游标增量拉取（Yjs `REMOTE_ORIGIN` 防止回环广播）。

## 快速上手

```bash
pnpm install
pnpm dev
```

> 运行要求：Node.js `>= 22.12.0` / pnpm `10.33.3`。开发服务器（[`apps/web/vite.config.ts`](./apps/web/vite.config.ts)）默认监听 `127.0.0.1:5178`，将 `/api` 代理至 `http://127.0.0.1:3000`（可通过 `VITE_API_PROXY_TARGET` 覆盖）。

## 架构与同步机制

<details>
<summary>查看 4 幕动态同步解说与全景流程图</summary>

<br />

![Vork Space 数据流与同步机制动态分幕解说](./docs/data-flow-sync-animated.svg)

![Vork Space 数据走向与 Local-First 同步机制流程图](./docs/data-flow-sync.svg)

</details>

<details>
<summary>查看 Monorepo 目录结构与技术栈</summary>

<br />

| 目录              | 包名                       | 职责                                                                                          |
| ----------------- | -------------------------- | --------------------------------------------------------------------------------------------- |
| `packages/core`   | `@vork-stack/space-core`   | 统一 Node / Workspace / Mutation / Sync 类型、Zod Schema 与目录树/面包屑工具                  |
| `packages/crdt`   | `@vork-stack/space-crdt`   | Yjs `Y.Doc` 会话管理与 `Uint8Array <-> Base64` 增量编解码                                     |
| `packages/client` | `@vork-stack/space-client` | IndexedDB 本地存储、离线 Mutation 队列、游标增量同步与 `vork-server` HTTP/SSE 传输层          |
| `packages/editor` | `@vork-stack/space-editor` | Tiptap Vue 3 无头编辑器 + Yjs 协同 + `vork-ui` 浮动气泡栏、`/` 斜杠菜单、表格工具栏与节点扩展 |
| `apps/web`        | `@vork-stack/space-web`    | 主前端应用（`VAppShell` 壳层、目录树、文档/频道/AI 助手视图、成员与插件管理弹窗）             |

- **技术栈**：Vue 3、Vue Router 4、Pinia 3、TypeScript ~5.9、Tiptap、Yjs、IndexedDB、`vork-ui`、Axios、DOMPurify、SCSS、Vite 7、Vitest 3。

</details>

<details>
<summary>常用脚本与部署说明</summary>

<br />

| 命令                | 说明                                                       |
| ------------------- | ---------------------------------------------------------- |
| `pnpm dev`          | 启动 `@vork-stack/space-web` 开发服务器（默认端口 `5178`） |
| `pnpm build`        | 构建 `@vork-stack/space-web` 生产产物                      |
| `pnpm typecheck`    | 递归运行全部子包的 TypeScript / Vue 类型检查               |
| `pnpm lint`         | 运行 `@vork-stack/space-web` ESLint 检查                   |
| `pnpm test`         | 递归运行工作区单元测试                                     |
| `pnpm format`       | Prettier 自动格式化                                        |
| `pnpm format:check` | Prettier 格式校验                                          |

生产环境部署 `@vork-stack/space-web` 静态产物时，需将 `/api` 同源反代至 `vork-server` 的 `SpaceModule` 接口，并关闭 SSE 响应缓冲以保证实时推送。

</details>

## 关联项目

- `vork-server` · `vork-ui`

## License

[MIT](./LICENSE)
