# AgentHub Web

AgentHub Web 是 AgentHub 的本地前端工作台。它提供会话列表、聊天输入、多 Agent 群聊、自定义 Agent、附件上传、权限审批提示、工作区文件树、Diff、在线编辑、版本历史，以及 HTML/Markdown/PPTX/本地部署产物预览。

前端只运行在浏览器中，通过 HTTP API + SSE 连接 `agenthub-acpx-proxy`；会话工作区、附件保存、`acpx` session 和文件读取都由代理仓库负责，前端不会直接访问本地文件系统。

## 技术栈

- Vite 6 + React 18 + TypeScript
- Tailwind CSS 4
- Radix UI / shadcn 风格基础组件
- MUI Icons、lucide-react
- react-markdown + remark-gfm + rehype-highlight

## 快速启动

先启动代理仓库：

```powershell
cd C:\Users\xiaol\Desktop\AgentHub\agenthub-acpx-proxy
npm.cmd install
npm.cmd start
```

再启动前端：

```powershell
cd C:\Users\xiaol\Desktop\AgentHub\agenthub-web
npm.cmd install
npm.cmd run dev -- --host 127.0.0.1
```

默认访问地址：

```text
http://127.0.0.1:5173
```

前端默认连接代理：

```text
http://127.0.0.1:3001
```

按项目约定，除非需要查看运行日志或验证运行问题，长期服务通常由用户手动启动。

## 常用命令

```powershell
npm.cmd run dev -- --host 127.0.0.1
npm.cmd run build
```

在 Windows PowerShell 中优先使用 `npm.cmd`，避免 `npm.ps1` 执行策略限制。

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `src/app/App.tsx` | 应用状态容器，负责会话、设置、HTTP/SSE、群聊调度和事件归并 |
| `src/app/api.ts` | API 地址规范化、JSON 请求、SSE 打开、工作区 API 封装和 token query 追加 |
| `src/app/config.ts` | 读取 `config/defaults.json`，归一化基础 Agent 和默认设置 |
| `src/app/agenthub.ts` | Agent 身份解析、Prompt 组装、Orchestrator 解析、事件文本抽取 |
| `src/app/storage.ts` | localStorage 持久化和旧数据兼容 |
| `src/app/components/` | 页面与聊天、Agent、设置、右侧工作区面板组件 |
| `src/app/components/ui/` | UI 基础组件 |
| `prompts/` | 平台 Prompt 与每轮 Prompt 模板 |
| `config/defaults.json` | 内置基础 Agent、默认连接地址、Orchestrator 默认设置 |
| `docs/` | 架构、功能、接口、设计、配置说明 |

## 配置入口

项目默认配置位于 `config/defaults.json`。该文件必须保持标准 JSON，不能写 `//` 或 `/* */` 注释；配置项说明和示例已放在 `_comments`、`_examples` 字段中，运行时代码会忽略这些说明字段。

浏览器设置保存到 localStorage：

- `agenthub.settings.v2`
- `agenthub.sessions.v2`
- `agenthub.customAgents.v1`
- `agenthub.chatUiState.v1`
- `agenthub.authToken`

因此，`config/defaults.json` 是首次加载或 localStorage 不存在时的默认值；用户在设置页修改后，以 localStorage 中的数据为准。

## 文档

- [架构设计](./docs/架构设计.md)
- [功能说明](./docs/功能说明.md)
- [接口协议](./docs/接口协议.md)
- [设计规范](./docs/设计规范.md)
- [配置与部署](./docs/配置与部署.md)

## 相关仓库

后端本地代理见 `../agenthub-acpx-proxy`。两个目录是独立 Git 仓库，提交需要分别执行。
