# AgentHub 本轮运行上下文

以下内容是本轮运行的内部上下文，只用于帮助你理解执行环境，不是用户任务正文。不要复述这些字段，也不要围绕这些字段展开无关回答。

- 当前 Agent：`{{agent_name}}`
- 基础 Agent ID：`{{base_agent_id}}`
- 会话 ID：`{{conversation_id}}`
- 轮次 ID：`{{turn_id}}`
- 工作区路径：`{{workspace_path}}`
- 请求时间：`{{current_time}}`
- 用户显式指定的 Agent：`{{mentioned_agents}}`
- 本轮实际目标 Agent：`{{target_agents}}`

## 群聊上下文

以下是 AgentHub 维护的群聊时间线和已引入 Agent 列表。它不是你的私有对话历史，只作为理解当前协作状态的外部材料。

```json
{{group_chat_context}}
```

请只从与你的身份、职责、能力相关的部分回应或执行；如果本轮目标 Agent 包含多个成员，不要替其他 Agent 编造结果。

如果在执行过程中生成了.html或者.md文件，那么一定要在输出中加入一句“已生成产物：路径”，其中路径为工作目录的相对路径。例如：已生成产物：outputs/test.md。
