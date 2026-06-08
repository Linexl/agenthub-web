import type {
  AgentOption,
  AgentPromptSnapshot,
  AgentRunView,
  ChatSession,
  ConversationAgent,
  CustomAgent,
  GroupChatContext,
  MentionableAgent,
  OrchestratorOutput,
  OrchestratorSettings,
  PermissionRequest,
  PermissionResolution,
  PermissionReview,
  ProxyEvent,
} from './types';
import platformPrompt from '../../prompts/platform-prompt.md?raw';
import everyTurnPrompt from '../../prompts/every-turn-prompt.md?raw';

export const ORCHESTRATOR_AGENT_ID = 'agenthub_orchestrator';

export const DEFAULT_ORCHESTRATOR_SYSTEM_PROMPT = [
  '你是 AgentHub 群聊 Orchestrator，只负责判断当前群聊是否需要继续调度已引入的 Agent。',
  '你只能从 dispatchableAgents 中选择 Agent，不能引入新 Agent，也不能调度自己。',
  '如果当前任务已经完成或无需继续协作，返回空 dispatches。',
  '只有需要向用户展示调度说明时 display 才返回 "true"，否则返回 "false"。',
  '必须只输出 JSON，不要输出 Markdown 代码块或额外解释。',
  'JSON 结构：{"display":"true","displayMessage":"可展示给用户的简短说明","dispatches":[{"agentName":"必须匹配可调度 Agent 名称","title":"任务标题","instruction":"发给该 Agent 的具体任务"}]}',
].join('\n');

export const AGENTS: AgentOption[] = [
  {
    id: 'codex',
    name: 'Codex',
    description: 'OpenAI 提供的代码助手，支持仓库理解、代码实现、补丁编辑和工程任务自动化。',
    provider: 'codex',
    runtime: 'acpx/codex',
    defaultSystemPrompt: '作为严谨的软件工程 Agent，优先理解仓库结构，按现有工程模式完成实现、测试与审查。',
    availableTools: ['read-files', 'write-files', 'run-shell', 'apply-patch', 'request-approval'],
    defaultTools: ['read-files', 'write-files', 'run-shell', 'apply-patch'],
    permissionBoundary: 'workspace-write',
    builtIn: true,
  },
  {
    id: 'claude',
    name: 'Claude Code',
    description: 'Anthropic 提供的代码助手，支持项目理解、文件编辑、需求拆解和编码工作流协作。',
    provider: 'claude',
    runtime: 'acpx/claude-code',
    defaultSystemPrompt: '作为代码协作 Agent，聚焦需求拆解、上下文理解、文件编辑和实现建议。',
    availableTools: ['read-files', 'write-files', 'run-shell', 'request-approval'],
    defaultTools: ['read-files', 'write-files', 'run-shell'],
    permissionBoundary: 'workspace-write',
    builtIn: true,
  },
  {
    id: 'opencode',
    name: 'OpenCode',
    description: 'OpenCode 提供的终端代码助手，支持代码生成、仓库操作和命令执行。',
    provider: 'opencode',
    runtime: 'acpx/opencode',
    defaultSystemPrompt: '作为终端代码协作 Agent，聚焦代码生成、仓库操作、命令执行和多模型开发工作流。',
    availableTools: ['read-files', 'write-files', 'run-shell', 'request-approval'],
    defaultTools: ['read-files', 'write-files', 'run-shell'],
    permissionBoundary: 'workspace-write',
    builtIn: true,
  },
];

export type AgentIdentity = {
  id: string;
  name: string;
  baseAgentId?: string;
  customAgent?: CustomAgent;
};

export type ConversationAgentSummary = AgentIdentity & {
  active: boolean;
};

export function createId(prefix: string) {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}_${crypto.randomUUID().replaceAll('-', '').slice(0, 24)}`;
  }

  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function deriveTitle(prompt: string) {
  const normalized = prompt.trim().replace(/\s+/g, ' ');
  return normalized || '新会话';
}

export function createSessionFromEvent(event: ProxyEvent): ChatSession {
  const timestamp = typeof event.createdAt === 'string' ? event.createdAt : nowIso();
  const agents = parseAgents(event);
  const id = String(event.conversationId || createId('conv'));

  return {
    id,
    title: typeof event.title === 'string' ? event.title : '新会话',
    workspaceName: typeof event.workspaceName === 'string' ? event.workspaceName : id,
    workspacePath: typeof event.workspacePath === 'string' ? event.workspacePath : '',
    agents,
    defaultAgentId: agents[0]?.agent || 'codex',
    introducedAgentIds: [],
    isGroupMode: false,
    createdAt: timestamp,
    updatedAt: typeof event.updatedAt === 'string' ? event.updatedAt : timestamp,
    turns: [],
    files: [],
  };
}

export function createRun(runId: string, agent: string): AgentRunView {
  const timestamp = nowIso();
  return {
    runId,
    agent,
    content: '',
    thoughtContent: '',
    events: [],
    permissions: [],
    status: 'running',
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function ensureAgent(agents: ConversationAgent[], agent: string) {
  const existing = agents.find((item) => item.agent === agent);
  if (existing) {
    return agents;
  }

  return [
    ...agents,
    {
      agent,
      status: 'unknown',
    },
  ];
}

export function getDefaultAgentId(settingsAgents: string[]) {
  return settingsAgents.find((agent) => agent !== ORCHESTRATOR_AGENT_ID) || 'codex';
}

export function allMentionableAgents(customAgents: CustomAgent[]): MentionableAgent[] {
  return [
    ...AGENTS.filter((agent) => !agent.isOrchestrator).map((agent) => ({
      id: agent.id,
      name: agent.name,
      description: agent.description,
      baseAgentId: agent.id,
      isOrchestrator: false,
    })),
    ...customAgents.map((agent) => {
      const baseAgent = findBaseAgent(agent.baseAgentId);
      return {
        id: agent.id,
        name: agent.name,
        description: agent.description || baseAgent.description,
        baseAgentId: baseAgent.id,
        customAgent: agent,
        isOrchestrator: false,
      };
    }),
  ];
}

export function resolveMentionableAgent(agentId: string, customAgents: CustomAgent[]): MentionableAgent | undefined {
  return allMentionableAgents(customAgents).find((agent) => agent.id === agentId);
}

export function uniqueAgentIds(agentIds: string[]) {
  return [...new Set(agentIds.filter((agentId) => agentId && agentId !== ORCHESTRATOR_AGENT_ID))];
}

export function resolveAgentIdentity({
  agent,
  snapshots,
  customAgents,
}: {
  agent: string;
  snapshots?: AgentPromptSnapshot[];
  customAgents: CustomAgent[];
}): AgentIdentity {
  const snapshot = findAgentSnapshot(agent, snapshots);
  const snapshotCustomAgent = snapshot
    ? customAgents.find((customAgent) => customAgent.id === snapshot.agentId)
    : undefined;
  if (snapshot) {
    return {
      id: snapshot.agentId,
      name: snapshotCustomAgent?.name || snapshot.name,
      baseAgentId: snapshot.baseAgentId,
      customAgent: snapshotCustomAgent,
    };
  }

  const customAgent = customAgents.find((item) => item.id === agent);
  if (customAgent) {
    return {
      id: customAgent.id,
      name: customAgent.name,
      baseAgentId: customAgent.baseAgentId,
      customAgent,
    };
  }

  const baseAgent = AGENTS.find((item) => item.id === agent);
  return {
    id: baseAgent?.id || agent,
    name: baseAgent?.name || agent,
    baseAgentId: baseAgent?.id,
  };
}

export function summarizeConversationAgents(
  session: ChatSession | undefined,
  customAgents: CustomAgent[],
): ConversationAgentSummary[] {
  if (!session) return [];

  const agents = new Map<string, ConversationAgentSummary>();
  const upsertAgent = (identity: AgentIdentity, active = false) => {
    const existing = agents.get(identity.id);
    agents.set(identity.id, {
      ...identity,
      active: Boolean(existing?.active || active),
    });
  };

  for (const turn of session.turns) {
    const snapshots = turn.backendPrompt?.agentSnapshots;
    for (const snapshot of snapshots || []) {
      upsertAgent(resolveAgentIdentity({ agent: snapshot.agentId, snapshots, customAgents }));
    }
    for (const run of turn.runs) {
      upsertAgent(
        resolveAgentIdentity({ agent: run.agent, snapshots, customAgents }),
        run.status === 'running',
      );
    }
  }

  if (agents.size === 0) {
    for (const agent of session.agents) {
      upsertAgent(resolveAgentIdentity({ agent: agent.agent, customAgents }), agent.status === 'running');
    }
  }

  return Array.from(agents.values());
}

export function filterVisibleConversationAgents(agents: ConversationAgentSummary[]) {
  return agents.filter((agent) => agent.id !== ORCHESTRATOR_AGENT_ID);
}

export function countConversationAgents(session: ChatSession | undefined, customAgents: CustomAgent[]) {
  const agents = summarizeConversationAgents(session, customAgents);
  const visibleAgents = filterVisibleConversationAgents(agents);
  return {
    total: visibleAgents.length,
    active: agents.filter((agent) => agent.active).length,
  };
}

export function createPromptPlan({
  selectedAgents,
  customAgents,
  conversationId,
  turnId,
  workspacePath,
  userMessage,
  groupChatContext,
  mentionedAgentIds = [],
  targetAgentIds,
  userMessagesByAgentId,
  includePromptEnhancements = true,
  includePlatformPrompt = false,
  currentTime = nowIso(),
}: {
  selectedAgents: string[];
  customAgents: CustomAgent[];
  conversationId: string;
  turnId: string;
  workspacePath?: string;
  userMessage: string;
  groupChatContext?: GroupChatContext;
  mentionedAgentIds?: string[];
  targetAgentIds?: string[];
  userMessagesByAgentId?: Record<string, string>;
  includePromptEnhancements?: boolean;
  includePlatformPrompt?: boolean;
  currentTime?: string;
}) {
  const selected = uniqueAgentIds((targetAgentIds || selectedAgents).length > 0 ? (targetAgentIds || selectedAgents) : ['codex']);
  const customAgentById = new Map(customAgents.map((agent) => [agent.id, agent]));
  const mentionableAgents = allMentionableAgents(customAgents);
  const agentNamesById = new Map(mentionableAgents.map((agent) => [agent.id, agent.name]));
  const mentionedAgentNames = mentionedAgentIds.map((id) => agentNamesById.get(id) || id).join(', ') || '无显式指定';
  const targetAgentNames = selected.map((id) => agentNamesById.get(id) || id).join(', ');
  const coworkAgentsText = groupChatContext ? renderCoworkAgents(groupChatContext) : '当前不是群聊上下文。';
  const groupChatContextText = groupChatContext ? renderGroupChatContext(groupChatContext) : '当前不是群聊上下文。';
  const snapshots = selected.map((agentId) =>
    createAgentPromptSnapshot({
      selectedAgentId: agentId,
      customAgent: customAgentById.get(agentId),
      conversationId,
      turnId,
      workspacePath,
      userMessage: userMessagesByAgentId?.[agentId] || userMessage,
      mentionedAgentNames,
      targetAgentNames,
      coworkAgentsText,
      groupChatContextText,
      includePromptEnhancements,
      includePlatformPrompt: includePromptEnhancements && includePlatformPrompt,
      currentTime,
    }),
  );
  const safeSnapshots = snapshots.length > 0 ? snapshots : [
    createAgentPromptSnapshot({
      selectedAgentId: 'codex',
      conversationId,
      turnId,
      workspacePath,
      userMessage,
      mentionedAgentNames,
      targetAgentNames,
      coworkAgentsText,
      groupChatContextText,
      includePromptEnhancements,
      includePlatformPrompt: includePromptEnhancements && includePlatformPrompt,
      currentTime,
    }),
  ];

  return {
    agents: safeSnapshots.map((snapshot) => snapshot.agentId),
    prompt: safeSnapshots[0]?.finalPrompt || userMessage,
    agentSnapshots: safeSnapshots,
    agentPrompts: safeSnapshots.map((snapshot) => ({
      agent: snapshot.agentId,
      baseAgent: snapshot.baseAgentId,
      prompt: snapshot.finalPrompt,
    })),
  };
}

export function createOrchestratorPromptPlan({
  orchestrator,
  conversationId,
  turnId,
  workspacePath,
  groupChatContext,
  dispatchableAgents,
  currentTime = nowIso(),
}: {
  orchestrator: OrchestratorSettings;
  conversationId: string;
  turnId: string;
  workspacePath?: string;
  groupChatContext: GroupChatContext;
  dispatchableAgents: MentionableAgent[];
  currentTime?: string;
}) {
  const baseAgent = findBaseAgent(orchestrator.baseAgentId);
  const input = {
    systemPrompt: orchestrator.systemPrompt,
    groupChatContext,
    dispatchableAgents: dispatchableAgents.map((agent) => ({
      id: agent.id,
      name: agent.name,
      description: agent.description,
    })),
  };
  const userMessage = JSON.stringify(input, null, 2);
  const snapshot: AgentPromptSnapshot = {
    agentId: ORCHESTRATOR_AGENT_ID,
    baseAgentId: baseAgent.id,
    name: 'Orchestrator',
    provider: baseAgent.provider,
    runtime: baseAgent.runtime,
    finalSystemPrompt: orchestrator.systemPrompt,
    finalPrompt: buildFinalPrompt(orchestrator.systemPrompt, userMessage),
    promptParts: {
      platform: '',
      everyTurn: '',
      customAgent: orchestrator.systemPrompt,
      userMessage,
    },
    enabledTools: [],
    permissionBoundary: baseAgent.permissionBoundary,
  };

  return {
    agents: [ORCHESTRATOR_AGENT_ID],
    prompt: snapshot.finalPrompt,
    agentSnapshots: [snapshot],
    agentPrompts: [
      {
        agent: ORCHESTRATOR_AGENT_ID,
        baseAgent: baseAgent.id,
        prompt: snapshot.finalPrompt,
      },
    ],
    currentTime,
    workspacePath,
    conversationId,
    turnId,
  };
}

function createAgentPromptSnapshot({
  selectedAgentId,
  customAgent,
  conversationId,
  turnId,
  workspacePath,
  userMessage,
  mentionedAgentNames,
  targetAgentNames,
  coworkAgentsText,
  groupChatContextText,
  includePromptEnhancements,
  includePlatformPrompt,
  currentTime,
}: {
  selectedAgentId: string;
  customAgent?: CustomAgent;
  conversationId: string;
  turnId: string;
  workspacePath?: string;
  userMessage: string;
  mentionedAgentNames: string;
  targetAgentNames: string;
  coworkAgentsText: string;
  groupChatContextText: string;
  includePromptEnhancements: boolean;
  includePlatformPrompt: boolean;
  currentTime: string;
}): AgentPromptSnapshot {
  const baseAgent = findBaseAgent(customAgent?.baseAgentId || selectedAgentId);
  const everyTurn = renderPromptTemplate(everyTurnPrompt, {
    agent_name: customAgent?.name || baseAgent.name,
    base_agent_id: baseAgent.id,
    conversation_id: conversationId,
    turn_id: turnId,
    workspace_path: workspacePath || '',
    current_time: currentTime,
    mentioned_agents: mentionedAgentNames,
    target_agents: targetAgentNames,
    cowork_agents: coworkAgentsText,
    group_chat_context: groupChatContextText,
  });
  const customAgentPrompt = includePromptEnhancements ? customAgent?.systemPrompt.trim() || '' : '';
  const promptParts = {
    platform: includePlatformPrompt ? platformPrompt.trim() : '',
    everyTurn: includePromptEnhancements ? everyTurn.trim() : '',
    customAgent: customAgentPrompt,
    userMessage,
  };
  const finalSystemPrompt = joinPromptSections([
    ['平台 Prompt', promptParts.platform],
    ['每轮对话 Prompt', promptParts.everyTurn],
    ['用户自定义 Agent Prompt', promptParts.customAgent],
  ]);
  const finalPrompt = buildFinalPrompt(finalSystemPrompt, promptParts.userMessage);

  return {
    agentId: customAgent?.id || baseAgent.id,
    baseAgentId: baseAgent.id,
    name: customAgent?.name || baseAgent.name,
    provider: baseAgent.provider,
    runtime: baseAgent.runtime,
    finalSystemPrompt,
    finalPrompt,
    promptParts,
    enabledTools: normalizeEnabledTools(baseAgent, customAgent),
    permissionBoundary: baseAgent.permissionBoundary,
  };
}

export function buildGroupChatContext(
  session: ChatSession,
  customAgents: CustomAgent[],
  introducedAgentIds = session.introducedAgentIds || [],
): GroupChatContext {
  const mentionableAgents = allMentionableAgents(customAgents);
  const agentById = new Map(mentionableAgents.map((agent) => [agent.id, agent]));
  const introducedAgents = uniqueAgentIds(introducedAgentIds).flatMap((id) => {
    const agent = agentById.get(id);
    if (!agent) return [];
    return {
      id: agent.id,
      name: agent.name,
      description: agent.description,
    };
  });

  const messages = session.turns.flatMap((turn) => {
    const userMessages = turn.userMessage
      ? [{
          id: turn.id,
          role: turn.kind === 'orchestrator' ? 'orchestrator' as const : turn.kind === 'system' ? 'system' as const : 'user' as const,
          content: turn.userMessage,
          createdAt: turn.createdAt,
        }]
      : [];
    const runMessages = turn.runs.flatMap((run) => {
      const snapshot = findAgentSnapshot(run.agent, turn.backendPrompt?.agentSnapshots);
      const agentId = snapshot?.agentId || run.agent;
      const agent = agentById.get(agentId);
      const content = run.content.trim();
      if (!content) return [];
      return {
        id: `${turn.id}:${run.runId}`,
        role: agentId === ORCHESTRATOR_AGENT_ID ? 'orchestrator' as const : 'agent' as const,
        agentId,
        agentName: agentId === ORCHESTRATOR_AGENT_ID ? 'Orchestrator' : agent?.name || snapshot?.name || run.agent,
        content,
        createdAt: run.updatedAt,
        runId: run.runId,
      };
    });
    return [...userMessages, ...runMessages];
  });

  return {
    groupConversationId: session.id,
    introducedAgents,
    messages,
  };
}

export function renderCoworkAgents(context: GroupChatContext) {
  if (context.introducedAgents.length === 0) return '暂无协作 Agent。';

  return context.introducedAgents
    .map((agent) => `${agent.name}：${agent.description?.trim() || '暂无详情'}`)
    .join('\n');
}

export function renderGroupChatContext(context: GroupChatContext) {
  const messages = [...context.messages]
    .sort((left, right) => timestampMs(left.createdAt) - timestampMs(right.createdAt))
    .slice(-40);
  if (messages.length === 0) return '暂无群聊对话记录。';

  return messages.map((message) => {
    const speaker = message.role === 'agent'
      ? message.agentName || message.agentId || 'agent'
      : message.role === 'orchestrator'
        ? 'Orchestrator'
        : message.role === 'user'
          ? '用户'
          : '系统';
    return `时间：${formatPromptTime(message.createdAt)} 发言人：${speaker} 内容：${message.content.trim()}`;
  }).join('\n');
}

function formatPromptTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('zh-CN', { hour12: false });
}

function timestampMs(iso: string) {
  const timestamp = new Date(iso).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

export function parseOrchestratorOutput(content: string): OrchestratorOutput {
  const text = content.trim();
  const jsonText = extractJsonText(text);
  const parsed = JSON.parse(jsonText) as Partial<OrchestratorOutput>;
  const display = parseDisplayFlag(parsed.display, !Object.prototype.hasOwnProperty.call(parsed, 'display'));
  const dispatches = Array.isArray(parsed.dispatches)
    ? parsed.dispatches.flatMap((item) => {
        if (!item || typeof item !== 'object') return [];
        const record = item as Record<string, unknown>;
        const agentName = typeof record.agentName === 'string' ? record.agentName.trim() : '';
        const title = typeof record.title === 'string' ? record.title.trim() : '';
        const instruction = typeof record.instruction === 'string' ? record.instruction.trim() : '';
        if (!agentName || !instruction) return [];
        return {
          agentName,
          title: title || '继续处理',
          instruction,
        };
      })
    : [];
  return {
    display,
    displayMessage: typeof parsed.displayMessage === 'string' && parsed.displayMessage.trim()
      ? parsed.displayMessage.trim()
      : dispatches.length > 0
        ? '已安排下一轮协作。'
        : '本次群聊调度已结束。',
    dispatches,
  };
}

function parseDisplayFlag(value: unknown, fallback: boolean) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.trim().toLowerCase() === 'true';
  return fallback;
}

function extractJsonText(text: string) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) return text.slice(start, end + 1);
  return text;
}

function findBaseAgent(agentId: string): AgentOption {
  return AGENTS.find((agent) => agent.id === agentId) || AGENTS[0];
}

function findAgentSnapshot(agent: string, snapshots?: AgentPromptSnapshot[]) {
  if (!snapshots?.length) return undefined;
  return (
    snapshots.find((snapshot) => snapshot.agentId === agent) ||
    snapshots.find((snapshot) => snapshot.baseAgentId === agent)
  );
}

function normalizeEnabledTools(baseAgent: AgentOption, customAgent?: CustomAgent) {
  const availableTools = baseAgent.availableTools || [];
  if (!customAgent) return baseAgent.defaultTools || [];
  return customAgent.enabledTools.filter((tool) => availableTools.includes(tool));
}

function renderPromptTemplate(template: string, variables: Record<string, string>) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => variables[key] || '');
}

function joinPromptSections(sections: Array<[string, string]>) {
  return sections
    .map(([title, content]) => [title.trim(), content.trim()] as const)
    .filter(([, content]) => content.length > 0)
    .map(([title, content]) => `## ${title}\n\n${content}`)
    .join('\n\n---\n\n');
}

function buildFinalPrompt(systemPrompt: string, userMessage: string) {
  if (!systemPrompt.trim()) return userMessage.trim();

  return [
    '<agenthub_internal_instructions>',
    systemPrompt.trim(),
    '</agenthub_internal_instructions>',
    '',
    '<user_request>',
    userMessage.trim(),
    '</user_request>',
  ]
    .filter((part) => part.length > 0)
    .join('\n');
}

export function eventText(event: ProxyEvent): string {
  if (typeof event.content === 'string') return event.content;
  if (typeof event.text === 'string') return event.text;
  if (typeof event.message === 'string') return event.message;
  if (typeof event.error === 'string') return event.error;

  const payload = asRecord(event.payload);
  if (payload) {
    const payloadText = textFromPayload(payload);
    if (payloadText) return payloadText;
  }

  return '';
}

export function eventLabel(event: ProxyEvent): string {
  const payload = asRecord(event.payload);
  const params = asRecord(payload?.params);
  const update = asRecord(params?.update);
  if (typeof update?.sessionUpdate === 'string') return update.sessionUpdate;

  return event.type || 'event';
}

export function isTextEvent(event: ProxyEvent) {
  if (event.type === 'raw') return true;
  const payload = asRecord(event.payload);
  if (!payload) return ['text', 'message', 'chunk', 'delta'].some((part) => event.type.includes(part));

  const params = asRecord(payload.params);
  const update = asRecord(params?.update);
  const sessionUpdate = typeof update?.sessionUpdate === 'string' ? update.sessionUpdate : '';

  return (
    sessionUpdate === 'agent_message_chunk' ||
    sessionUpdate === 'agent_thought_chunk' ||
    sessionUpdate.includes('message') ||
    sessionUpdate.includes('chunk') ||
    textFromPayload(payload).length > 0
  );
}

export function isThoughtEvent(event: ProxyEvent) {
  const payload = asRecord(event.payload);
  const params = asRecord(payload?.params);
  const update = asRecord(params?.update);
  const sessionUpdate = typeof update?.sessionUpdate === 'string' ? update.sessionUpdate : '';

  return sessionUpdate === 'agent_thought_chunk' || event.type === 'thinking';
}

export function runStatusFromEvent(event: ProxyEvent, currentStatus: AgentRunView['status']) {
  if (event.type === 'error') return 'error';
  if (event.type === 'done') return event.exitCode === 0 || event.exitCode == null ? 'done' : 'error';
  if (event.type === 'cancelled') return 'cancelled';
  return currentStatus;
}

export function applyPermissionEvent(
  permissions: PermissionReview[],
  event: ProxyEvent,
): PermissionReview[] {
  if (!event.permission) return permissions;

  if (event.type === 'permission.requested' && isPermissionRequest(event.permission)) {
    const request = event.permission;
    const existing = permissions.find((item) => item.request.requestId === request.requestId);
    if (existing) {
      return permissions.map((item) =>
        item.request.requestId === request.requestId ? { ...item, request } : item,
      );
    }
    return [...permissions, { request, status: 'pending' }];
  }

  if (event.type === 'permission.resolved' && isPermissionResolution(event.permission)) {
    const resolution = event.permission;
    const nextStatus = resolution.decision === 'approve' ? 'approved' : 'denied';
    const existing = permissions.find((item) => item.request.requestId === resolution.requestId);
    if (!existing) return permissions;
    return permissions.map((item) =>
      item.request.requestId === resolution.requestId
        ? { ...item, resolution, status: nextStatus }
        : item,
    );
  }

  return permissions;
}

export function extractArtifacts(events: ProxyEvent[]) {
  const text = events.map((event) => eventText(event)).filter(Boolean).join('\n');
  const files = new Set<string>();
  const urls = new Set<string>();
  const codeBlocks: { language: string; code: string }[] = [];
  const diffs: string[] = [];

  const filePattern = /(?:[A-Za-z]:\\|\.{1,2}[\\/]|[\w@.-]+[\\/])[\w@./\\ -]+\.(?:ts|tsx|js|jsx|json|md|css|html|mjs|cjs|py|yml|yaml|txt|sh|ps1)/g;
  const urlPattern = /https?:\/\/[^\s)"'<>]+/g;
  const codePattern = /```(\w*)\n([\s\S]*?)```/g;

  for (const match of text.matchAll(filePattern)) files.add(match[0].trim());
  for (const match of text.matchAll(urlPattern)) urls.add(match[0].trim());
  for (const match of text.matchAll(codePattern)) {
    const language = match[1] || 'text';
    const code = match[2] || '';
    codeBlocks.push({ language, code });
    if (language === 'diff' || code.includes('diff --git') || code.includes('@@')) {
      diffs.push(code);
    }
  }

  return {
    files: [...files].slice(0, 80),
    urls: [...urls].slice(0, 20),
    codeBlocks: codeBlocks.slice(0, 20),
    diffs: diffs.slice(0, 20),
  };
}

function parseAgents(event: ProxyEvent): ConversationAgent[] {
  if (!Array.isArray(event.agents)) return [];

  return event.agents.flatMap((item) => {
    const record = asRecord(item);
    if (!record || typeof record.agent !== 'string') return [];
    return {
      agent: record.agent,
      status: 'idle' as const,
    };
  });
}

function isPermissionRequest(value: unknown): value is PermissionRequest {
  const record = asRecord(value);
  return Boolean(record && typeof record.requestId === 'string' && Array.isArray(record.options));
}

function isPermissionResolution(value: unknown): value is PermissionResolution {
  const record = asRecord(value);
  return Boolean(
    record &&
      typeof record.requestId === 'string' &&
      (record.decision === 'approve' || record.decision === 'deny'),
  );
}

function textFromPayload(payload: Record<string, unknown>): string {
  if (typeof payload.text === 'string') return payload.text;
  if (typeof payload.content === 'string') return payload.content;
  if (typeof payload.message === 'string') return payload.message;

  const params = asRecord(payload.params);
  const update = asRecord(params?.update);
  const content = asRecord(update?.content);
  if (typeof content?.text === 'string') return content.text;

  const chunk = asRecord(update?.chunk);
  if (typeof chunk?.text === 'string') return chunk.text;

  if (Array.isArray(update?.content)) {
    return update.content
      .map((item) => {
        const block = asRecord(item);
        return typeof block?.text === 'string' ? block.text : '';
      })
      .join('');
  }

  if (typeof update?.text === 'string') return update.text;
  if (typeof payload.delta === 'string') return payload.delta;

  return '';
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
