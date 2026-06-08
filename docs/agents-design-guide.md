# Agent 体系设计与前端实现说明

相关前端组件结构、会话渲染和产物预览契约见 [frontend-architecture.md](./frontend-architecture.md)。

## 目标

AgentHub 将 Agent 分为基础 Agent 和自定义 Agent。基础 Agent 由平台定义能力边界；自定义 Agent 由用户基于基础 Agent 配置名称、描述、System Prompt 和工具子集。

当前前端已实现 Agents 子页面和本地自定义 Agent 管理。为了兼容现有后端，会话创建和提示发送仍向后端传递基础 Agent id。

## 分层模型

### BaseAgent

基础 Agent 是平台内置配置，定义 provider、runtime、默认 System Prompt、可用工具和权限边界。用户不能直接编辑基础 Agent。

关键字段：

```ts
type AgentOption = {
  id: string;
  name: string;
  description: string;
  provider?: 'codex' | 'claude' | 'opencode' | 'openai' | 'local';
  runtime?: string;
  defaultSystemPrompt?: string;
  availableTools?: string[];
  defaultTools?: string[];
  permissionBoundary?: 'read-only' | 'workspace-write' | 'full-access';
  builtIn?: boolean;
};
```

### CustomAgent

自定义 Agent 基于一个基础 Agent 创建。它不能突破基础 Agent 的工具和权限边界。

```ts
type CustomAgent = {
  id: string;
  baseAgentId: string;
  name: string;
  description: string;
  avatarIcon: string;
  avatarColor: string;
  systemPrompt: string;
  enabledTools: string[];
  defaultSelected: boolean;
  createdAt: string;
  updatedAt: string;
};
```

### AgentSnapshot

后端正式支持自定义 Agent 后，建议在每次运行前生成快照并保存到会话历史，避免用户后续编辑 Agent 影响历史回放。

```ts
type AgentSnapshot = {
  agentId: string;
  baseAgentId: string;
  name: string;
  provider: string;
  runtime: string;
  finalSystemPrompt: string;
  finalPrompt: string;
  promptParts: {
    platform: string;
    everyTurn: string;
    customAgent: string;
    userMessage: string;
  };
  enabledTools: string[];
  permissionBoundary: string;
};
```

## Prompt 组装规则

当前前端按内部指令生成 `finalSystemPrompt`，其中平台层只在会话首轮注入，每轮上下文会随每次用户消息注入：

- 平台 Prompt：`prompts/platform-prompt.md`
- 每轮对话 Prompt：`prompts/every-turn-prompt.md`
- 用户自定义 Agent Prompt：`CustomAgent.systemPrompt`

发送对话时，`finalPrompt` 使用显式边界隔离内部指令和用户请求：

```text
<agenthub_internal_instructions>
首轮：平台 Prompt + 每轮对话 Prompt + 用户自定义 Agent Prompt
后续轮次：每轮对话 Prompt + 用户自定义 Agent Prompt
</agenthub_internal_instructions>

<user_request>
用户本轮消息
</user_request>
```

每轮对话 Prompt 会在发送前替换运行时变量，例如 `{{agent_name}}`、`{{base_agent_id}}`、`{{conversation_id}}`、`{{turn_id}}`、`{{workspace_path}}` 和 `{{current_time}}`。

用户自定义 Agent Prompt 只能补充角色、偏好和任务约束，不能提升权限，也不能覆盖平台 Prompt 和每轮对话 Prompt。基础 Agent 的 `defaultSystemPrompt` 暂不参与最终拼接，基础 Agent 仍作为 provider、runtime、工具集合和权限边界来源。

## 工具权限规则

自定义 Agent 的工具必须是基础 Agent 工具的子集：

```ts
customAgent.enabledTools ⊆ baseAgent.availableTools
```

前端页面已经按这个规则限制工具选择。后端仍必须再次校验，不能只信任前端。

权限判断建议分三层：

1. 平台全局安全规则。
2. 基础 Agent 的 permissionBoundary 和 availableTools。
3. 当前会话的审批策略，例如 allow-all、deny-all 或 ask。

## 当前前端实现

已新增页面：

- `src/app/components/AgentsPage.tsx`

已扩展文件：

- `src/app/types.ts`
- `src/app/agenthub.ts`
- `src/app/storage.ts`
- `src/app/App.tsx`
- `src/app/components/LeftSidebar.tsx`
- `src/app/components/AgentsPage.tsx`

已新增 Prompt 文件：

- `prompts/platform-prompt.md`
- `prompts/every-turn-prompt.md`

本地存储 key：

```ts
agenthub.customAgents.v1
```

当前页面能力：

- 查看基础 Agent。
- 基于基础 Agent 创建自定义 Agent。
- 编辑自定义 Agent 名称、描述、System Prompt。
- 选择自定义 Agent 可用工具子集。
- 设置基础或自定义 Agent 为默认启用。
- 删除自定义 Agent。
- 右侧展示运行配置预览和 Prompt 拼接顺序。
- 发送对话时保留聊天气泡中的用户原文，WebSocket 请求的 `prompt` 字段发送带内部指令边界和用户请求边界的最终 Prompt。

## 与现有后端的兼容策略

现有后端接收：

```json
{
  "type": "prompt",
  "agents": ["codex"],
  "prompt": "..."
}
```

当前前端如果用户选择的是自定义 Agent，会将 `agents` 映射为 `baseAgentId`，同时把带边界的最终 Prompt 放入 `prompt` 字段，并附带 `userPrompt` 与 `agentSnapshots` 供后端后续消费。例如：

```json
{
  "selectedAgents": ["custom_agent_xxx"]
}
```

发送给后端前解析为：

```json
{
  "type": "prompt",
  "agents": ["codex"],
  "prompt": "<agenthub_internal_instructions>\n...\n</agenthub_internal_instructions>\n\n<user_request>\n用户输入原文\n</user_request>",
  "userPrompt": "用户输入原文",
  "agentSnapshots": [
    {
      "agentId": "custom_agent_xxx",
      "baseAgentId": "codex",
      "finalPrompt": "...",
      "enabledTools": ["read-files", "write-files"]
    }
  ]
}
```

这样不会破坏现有后端协议：旧后端仍只需要读取 `agents` 和 `prompt` 即可执行；新后端可以进一步读取 `userPrompt` 和 `agentSnapshots` 做审计、回放和后端侧校验。

## 后端后续建议

后端支持自定义 Agent 后，建议正式消费 prompt 请求中的 `agentSnapshots` 字段：

```json
{
  "type": "prompt",
  "conversationId": "conv_xxx",
  "turnId": "turn_xxx",
  "agents": ["codex"],
  "prompt": "<agenthub_internal_instructions>\n...\n</agenthub_internal_instructions>\n\n<user_request>\n请实现登录页\n</user_request>",
  "userPrompt": "请实现登录页",
  "agentSnapshots": [
    {
      "agentId": "custom_agent_frontend",
      "baseAgentId": "codex",
      "name": "前端页面专家",
      "provider": "codex",
      "runtime": "acpx/codex",
      "finalSystemPrompt": "...",
      "finalPrompt": "...",
      "promptParts": {
        "platform": "...",
        "everyTurn": "...",
        "customAgent": "...",
        "userMessage": "请实现登录页"
      },
      "enabledTools": ["read-files", "write-files", "run-shell"],
      "permissionBoundary": "workspace-write"
    }
  ]
}
```

后端收到后应：

1. 根据 baseAgentId 读取平台内置基础 Agent。
2. 校验 enabledTools 是否为 availableTools 子集。
3. 校验 permissionBoundary 不超过基础 Agent 边界。
4. 使用 `promptParts` 或 `finalPrompt` 记录本轮实际提示词。
5. 将 AgentSnapshot 保存到会话运行记录。

## 产品约束建议

第一版建议保持以下限制：

- 自定义 Agent 只能基于一个基础 Agent。
- 自定义 Agent 不能修改 provider/runtime。
- 自定义 Agent 不能新增基础 Agent 不支持的工具。
- 自定义 Agent 先做本地个人配置，后续再支持共享和团队模板。
- 历史会话必须保存 AgentSnapshot，而不是只保存 customAgentId。

## Agent 产物输出约定

当前前端通过硬规则从 Agent 回复中识别产物。Agent 如果生成了可预览文件，应在回复中单独输出一行：

```text
已生成产物：outputs/index.html
```

或：

```text
已生成产物：outputs/report.md
```

约束：

- 路径必须是当前会话 workspace 内的相对路径。
- 路径对应的就是真实产物文件，不使用 JSON 描述文件。
- 当前只支持 `.html`、`.htm`、`.md`、`.markdown`。
- 标记行会被前端从正文中移除，并显示为独立的产物消息气泡。
