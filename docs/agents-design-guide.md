# Agent 体系设计与前端实现说明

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
  enabledTools: string[];
  permissionBoundary: string;
};
```

## Prompt 拼接规则

建议运行时按以下顺序生成最终 System Prompt：

```text
平台安全规则
+
基础 Agent 默认 System Prompt
+
用户自定义 System Prompt
+
当前会话与工作区上下文
```

用户自定义 System Prompt 只能补充角色、偏好和任务约束，不能提升权限，也不能覆盖平台安全规则。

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

## 与现有后端的兼容策略

现有后端接收：

```json
{
  "type": "prompt",
  "agents": ["codex"],
  "prompt": "..."
}
```

当前前端如果用户选择的是自定义 Agent，会将其映射为 `baseAgentId` 后发送。例如：

```json
{
  "selectedAgents": ["custom_agent_xxx"]
}
```

发送给后端前解析为：

```json
{
  "agents": ["codex"]
}
```

这样不会破坏现有后端协议，但后端暂时不会消费自定义 System Prompt。

## 后端后续建议

后端支持自定义 Agent 后，建议会话创建或 prompt 请求增加 `agentSnapshots` 字段：

```json
{
  "type": "prompt",
  "conversationId": "conv_xxx",
  "turnId": "turn_xxx",
  "agents": ["custom_agent_frontend"],
  "agentSnapshots": [
    {
      "agentId": "custom_agent_frontend",
      "baseAgentId": "codex",
      "name": "前端页面专家",
      "provider": "codex",
      "runtime": "acpx/codex",
      "finalSystemPrompt": "...",
      "enabledTools": ["read-files", "write-files", "run-shell"],
      "permissionBoundary": "workspace-write"
    }
  ],
  "prompt": "..."
}
```

后端收到后应：

1. 根据 baseAgentId 读取平台内置基础 Agent。
2. 校验 enabledTools 是否为 availableTools 子集。
3. 校验 permissionBoundary 不超过基础 Agent 边界。
4. 拼接最终 System Prompt。
5. 将 AgentSnapshot 保存到会话运行记录。

## 产品约束建议

第一版建议保持以下限制：

- 自定义 Agent 只能基于一个基础 Agent。
- 自定义 Agent 不能修改 provider/runtime。
- 自定义 Agent 不能新增基础 Agent 不支持的工具。
- 自定义 Agent 先做本地个人配置，后续再支持共享和团队模板。
- 历史会话必须保存 AgentSnapshot，而不是只保存 customAgentId。
