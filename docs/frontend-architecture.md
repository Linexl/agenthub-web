# AgentHub Web 前端结构说明

## 目录边界

`src/app/App.tsx` 是应用状态容器，负责会话列表、WebSocket 连接、后端事件归一化、设置和页面切换。

`src/app/components/ChatArea.tsx` 是聊天主区域容器，负责：

- 会话 header、活跃 Agent 数量和连接状态展示
- 消息区自动滚动
- 输入框、发送、取消和权限审批入口
- 将会话 turn/run 数据分发给消息组件

`src/app/components/chat/` 存放聊天消息相关组件：

| 文件 | 职责 |
| --- | --- |
| `ChatMessageBlocks.tsx` | 用户消息、Agent 回复、权限卡片、调试 prompt 块、Agent 头像跳转 |
| `MarkdownMessage.tsx` | Agent Markdown 回复渲染、GFM、代码块高亮和复制 |
| `Artifacts.tsx` | `已生成产物：path` 解析、产物消息气泡、全屏预览 |

`src/app/components/LeftSidebar.tsx` 管理会话列表、搜索、置顶、归档、右键菜单和滑动归档。

`src/app/components/AgentsPage.tsx` 管理基础 Agent、自定义 Agent、头像选择、描述和 System Prompt 编辑。

`src/app/components/SettingsPage.tsx` 管理连接设置、调试开关和已归档会话恢复/彻底删除。

## 会话消息渲染

聊天消息按 `ChatSession.turns[].runs[]` 渲染：

- `UserTurnBlock` 渲染用户消息，靠右显示。
- `RunBlock` 渲染单个 Agent 回复，靠左显示 Agent 头像、名称、运行耗时或完成时间。
- Agent 头像点击后跳转到对应基础 Agent 或自定义 Agent 详情。
- Agent 回复正文使用 `MarkdownMessage` 渲染。
- Agent 回复中的思考过程折叠在同一个回复气泡顶部。
- 产物卡片作为独立的 Agent 消息气泡显示，不嵌套在正文气泡内。

## Markdown 渲染

`MarkdownMessage` 使用：

- `react-markdown`
- `remark-gfm`
- `rehype-highlight`

代码块使用浅色编辑器风格。只有明确声明语言的代码块才显示语言标签；未声明语言时不显示 `code` 标签。

## 产物识别与预览

当前产物识别是纯前端硬规则解析，只识别独立行：

```text
已生成产物：outputs/index.html
已生成产物：outputs/report.md
```

支持后缀：

- `.html` / `.htm`
- `.md` / `.markdown`

不支持 `.json` 描述文件。`已生成产物：...` 后面的路径就是实际产物文件路径。

解析后的标记行会从 Agent 正文中移除，并渲染为原生聊天气泡样式的产物消息。点击产物气泡会打开全屏预览。

## 产物读取契约

前端通过 WebSocket 请求后端读取产物：

```json
{
  "type": "artifact.read",
  "conversationId": "conv_xxx",
  "path": "outputs/index.html",
  "requestId": "artifact_xxx"
}
```

后端返回：

```json
{
  "type": "artifact.content",
  "conversationId": "conv_xxx",
  "requestId": "artifact_xxx",
  "artifact": {
    "path": "outputs/index.html",
    "name": "index.html",
    "size": 1234,
    "updatedAt": "2026-06-07T12:00:00.000Z",
    "mimeType": "text/html",
    "content": "<html>...</html>"
  }
}
```

读取失败返回：

```json
{
  "type": "artifact.error",
  "conversationId": "conv_xxx",
  "requestId": "artifact_xxx",
  "path": "outputs/index.html",
  "message": "读取产物失败"
}
```

后端按当前会话 workspace 拼接相对路径，并限制：

- 路径必须是工作区内相对路径。
- 不允许越过会话 workspace。
- 文件大小暂限制为 2MB。
- 只允许 HTML 和 Markdown 文本预览。

## 自动滚动

`ChatArea` 内部维护消息滚动容器：

- 切换会话时强制滚动到最新消息。
- 同一会话有新消息时，如果用户本来在底部附近，则自动跟随。
- 用户主动向上滚动查看历史时，不会被强制拉回底部。

## 状态持久化

浏览器端本地持久化由 `src/app/storage.ts` 负责：

- 会话列表、置顶、归档和消息历史
- 自定义 Agent
- 设置项

后端 workspace 索引由 `agenthub-acpx-proxy` 维护。前端不直接访问本地文件系统，只通过 WebSocket 命令请求工作区文件列表或产物内容。
