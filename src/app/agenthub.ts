import type {
  AgentOption,
  AgentPromptSnapshot,
  AgentRunView,
  ChatSession,
  ConversationAgent,
  CustomAgent,
  PermissionRequest,
  PermissionResolution,
  PermissionReview,
  ProxyEvent,
} from './types';
import platformPrompt from '../../prompts/platform-prompt.md?raw';
import everyTurnPrompt from '../../prompts/every-turn-prompt.md?raw';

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

export function countConversationAgents(session: ChatSession | undefined, customAgents: CustomAgent[]) {
  const agents = summarizeConversationAgents(session, customAgents);
  return {
    total: agents.length,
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
  includePromptEnhancements?: boolean;
  includePlatformPrompt?: boolean;
  currentTime?: string;
}) {
  const selected = selectedAgents.length > 0 ? [...new Set(selectedAgents)] : ['codex'];
  const customAgentById = new Map(customAgents.map((agent) => [agent.id, agent]));
  const snapshots = selected.map((agentId) =>
    createAgentPromptSnapshot({
      selectedAgentId: agentId,
      customAgent: customAgentById.get(agentId),
      conversationId,
      turnId,
      workspacePath,
      userMessage,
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
      includePromptEnhancements,
      includePlatformPrompt: includePromptEnhancements && includePlatformPrompt,
      currentTime,
    }),
  ];

  return {
    agents: [...new Set(safeSnapshots.map((snapshot) => snapshot.baseAgentId))],
    prompt: safeSnapshots[0]?.finalPrompt || userMessage,
    agentSnapshots: safeSnapshots,
  };
}

function createAgentPromptSnapshot({
  selectedAgentId,
  customAgent,
  conversationId,
  turnId,
  workspacePath,
  userMessage,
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
