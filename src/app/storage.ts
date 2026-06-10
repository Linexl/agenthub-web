import { AGENTS, defaultSettings } from './config';
import { MOCK_AGENT_TOOL_IDS } from './agentTools';
import { normalizeApiBaseUrl } from './api';
import type {
  AgentPromptSnapshot,
  AgentRunView,
  BackendPromptDebug,
  ChatSession,
  CustomAgent,
  LocalTurn,
  SettingsState,
} from './types';

const SESSIONS_KEY = 'agenthub.sessions.v2';
const SETTINGS_KEY = 'agenthub.settings.v2';
const CUSTOM_AGENTS_KEY = 'agenthub.customAgents.v1';
const CHAT_UI_STATE_KEY = 'agenthub.chatUiState.v1';
const LEGACY_SESSIONS_KEY = 'agenthub.sessions.v1';
const MAX_PERSISTED_SESSIONS = 100;
const MAX_COMPACT_RUN_TEXT = 80_000;
const MAX_COMPACT_PROMPT_TEXT = 12_000;
const MAX_MINIMAL_RUN_TEXT = 12_000;

export type ChatUiState = {
  activeSessionId: string;
};

export function loadSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(normalizeSession).filter(Boolean) : [];
    }

    const legacy = localStorage.getItem(LEGACY_SESSIONS_KEY);
    if (!legacy) return [];
    const parsedLegacy = JSON.parse(legacy);
    return Array.isArray(parsedLegacy) ? parsedLegacy.map(normalizeSession).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: ChatSession[]) {
  const persistableSessions = sessions.slice(0, MAX_PERSISTED_SESSIONS);
  const payloads = [
    persistableSessions,
    persistableSessions.map(compactSession),
    persistableSessions.slice(0, 50).map(compactSession),
    persistableSessions.slice(0, 20).map(minimizeSession),
    persistableSessions.slice(0, 5).map(minimizeSession),
    persistableSessions.slice(0, 1).map(sessionShell),
  ];

  for (const payload of payloads) {
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(payload));
      return;
    } catch (error) {
      if (!isStorageQuotaError(error)) throw error;
    }
  }

  try {
    localStorage.removeItem(SESSIONS_KEY);
  } catch {
    // Storage may be unavailable or already over quota.
  }
}

export function loadSettings(): SettingsState {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings;
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(settings: SettingsState) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(settings)));
}

export function loadCustomAgents(): CustomAgent[] {
  try {
    const raw = localStorage.getItem(CUSTOM_AGENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeCustomAgent).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function saveCustomAgents(agents: CustomAgent[]) {
  localStorage.setItem(CUSTOM_AGENTS_KEY, JSON.stringify(agents.map(normalizeCustomAgent).filter(Boolean)));
}

export function loadChatUiState(): ChatUiState {
  try {
    const raw = localStorage.getItem(CHAT_UI_STATE_KEY);
    if (!raw) return createEmptyChatUiState();
    return normalizeChatUiState(JSON.parse(raw));
  } catch {
    return createEmptyChatUiState();
  }
}

export function saveChatUiState(state: ChatUiState) {
  localStorage.setItem(CHAT_UI_STATE_KEY, JSON.stringify(normalizeChatUiState(state)));
}

function createEmptyChatUiState(): ChatUiState {
  return {
    activeSessionId: '',
  };
}

function normalizeChatUiState(value: unknown): ChatUiState {
  const record = asRecord(value);
  return {
    activeSessionId: typeof record?.activeSessionId === 'string' ? record.activeSessionId : '',
  };
}

function normalizeSettings(value: Partial<SettingsState> & { approveAll?: unknown; denyAll?: unknown; wsUrl?: unknown }): SettingsState {
  const selectedAgent = Array.isArray(value.selectedAgents)
    ? value.selectedAgents
        .filter((agent): agent is string => typeof agent === 'string' && agent.trim().length > 0)
        .map(normalizeAgentId)
        .find((agent) => AGENTS.some((baseAgent) => baseAgent.id === agent) || isCustomAgentId(agent))
    : undefined;
  const toolApprovalMode =
    value.toolApprovalMode === 'allow-all' || value.toolApprovalMode === 'deny-all'
      ? value.toolApprovalMode
      : value.denyAll === true
        ? 'deny-all'
        : defaultSettings.toolApprovalMode;

  return {
    ...defaultSettings,
    ...value,
    apiBaseUrl: normalizeApiBaseUrl(
      typeof value.apiBaseUrl === 'string'
        ? value.apiBaseUrl
        : typeof value.wsUrl === 'string'
          ? value.wsUrl
          : defaultSettings.apiBaseUrl,
    ),
    selectedAgents: selectedAgent ? [selectedAgent] : defaultSettings.selectedAgents,
    toolApprovalMode,
    promptEnhancementsEnabled:
      typeof value.promptEnhancementsEnabled === 'boolean'
        ? value.promptEnhancementsEnabled
        : defaultSettings.promptEnhancementsEnabled,
    showThoughtProcess:
      typeof value.showThoughtProcess === 'boolean'
        ? value.showThoughtProcess
        : defaultSettings.showThoughtProcess,
    debugMode: Boolean(value.debugMode),
    orchestrator: normalizeOrchestratorSettings(value.orchestrator),
  };
}

function normalizeOrchestratorSettings(value: unknown): SettingsState['orchestrator'] {
  const record = asRecord(value);
  const baseAgentId = typeof record?.baseAgentId === 'string' && AGENTS.some((agent) => agent.id === record.baseAgentId)
    ? record.baseAgentId
    : defaultSettings.orchestrator.baseAgentId;
  const maxDispatchRounds = clampInteger(record?.maxDispatchRounds, 1, 8, defaultSettings.orchestrator.maxDispatchRounds);
  const maxDispatchesPerAgent = clampInteger(
    record?.maxDispatchesPerAgent,
    1,
    8,
    defaultSettings.orchestrator.maxDispatchesPerAgent,
  );
  return {
    baseAgentId,
    avatarIcon: typeof record?.avatarIcon === 'string' && record.avatarIcon.trim()
      ? record.avatarIcon
      : defaultSettings.orchestrator.avatarIcon,
    avatarColor: typeof record?.avatarColor === 'string' && record.avatarColor.trim()
      ? record.avatarColor
      : defaultSettings.orchestrator.avatarColor,
    systemPrompt:
      typeof record?.systemPrompt === 'string' && record.systemPrompt.trim()
        ? record.systemPrompt
        : defaultSettings.orchestrator.systemPrompt,
    maxDispatchRounds,
    maxDispatchesPerAgent,
  };
}

function normalizeSession(value: unknown): ChatSession {
  const record = asRecord(value);
  const timestamp = typeof record?.createdAt === 'string' ? record.createdAt : new Date().toISOString();
  const id = typeof record?.id === 'string' ? record.id : '';

  return {
    id,
    title: typeof record?.title === 'string' ? record.title : '新会话',
    workspaceName:
      typeof record?.workspaceName === 'string'
        ? record.workspaceName
        : typeof record?.id === 'string'
          ? record.id
          : '',
    workspacePath: typeof record?.workspacePath === 'string' ? record.workspacePath : '',
    agents: Array.isArray(record?.agents)
      ? record.agents.flatMap((agentValue) => {
          const agent = asRecord(agentValue);
          if (!agent || typeof agent.agent !== 'string') return [];
          return {
            agent: agent.agent,
            status:
              agent.status === 'running' || agent.status === 'error' || agent.status === 'idle'
                ? agent.status
                : 'unknown',
          };
        })
      : typeof record?.agent === 'string'
        ? [{ agent: record.agent, status: 'unknown' }]
        : [],
    createdAt: timestamp,
    updatedAt: typeof record?.updatedAt === 'string' ? record.updatedAt : timestamp,
    pinnedAt: typeof record?.pinnedAt === 'string' ? record.pinnedAt : undefined,
    archivedAt: typeof record?.archivedAt === 'string' ? record.archivedAt : undefined,
    unreadCount: typeof record?.unreadCount === 'number' && Number.isFinite(record.unreadCount)
      ? Math.max(0, Math.floor(record.unreadCount))
      : 0,
    defaultAgentId: typeof record?.defaultAgentId === 'string' ? record.defaultAgentId : undefined,
    introducedAgentIds: Array.isArray(record?.introducedAgentIds)
      ? record.introducedAgentIds.filter((agent): agent is string => typeof agent === 'string')
      : [],
    isGroupMode: Boolean(record?.isGroupMode),
    turns: Array.isArray(record?.turns) ? record.turns.map(normalizeTurn).filter(Boolean) : [],
    files: Array.isArray(record?.files) ? record.files.map(normalizeWorkspaceFile).filter(Boolean) : [],
    filesUpdatedAt: typeof record?.filesUpdatedAt === 'string' ? record.filesUpdatedAt : undefined,
    filesTruncated: Boolean(record?.filesTruncated),
  };
}

function normalizeCustomAgent(value: unknown): CustomAgent | null {
  const record = asRecord(value);
  if (!record || typeof record.id !== 'string' || typeof record.baseAgentId !== 'string') return null;
  const baseAgentId = normalizeAgentId(record.baseAgentId);
  const baseAgent = AGENTS.find((agent) => agent.id === baseAgentId) || AGENTS[0];
  const timestamp = typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString();

  return {
    id: record.id,
    baseAgentId: baseAgent.id,
    name: typeof record.name === 'string' && record.name.trim() ? record.name : `${baseAgent.name} 自定义 Agent`,
    description: typeof record.description === 'string' ? record.description : '',
    avatarIcon: typeof record.avatarIcon === 'string' ? record.avatarIcon : 'sparkles',
    avatarColor: typeof record.avatarColor === 'string' ? record.avatarColor : 'from-blue-500 to-purple-600',
    systemPrompt: typeof record.systemPrompt === 'string' ? record.systemPrompt : '',
    enabledTools: [...MOCK_AGENT_TOOL_IDS],
    defaultSelected: Boolean(record.defaultSelected),
    createdAt: timestamp,
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : timestamp,
  };
}

function normalizeWorkspaceFile(value: unknown) {
  const record = asRecord(value);
  if (!record || typeof record.path !== 'string' || typeof record.name !== 'string') return null;
  return {
    path: record.path,
    name: record.name,
    size: typeof record.size === 'number' ? record.size : 0,
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : undefined,
  };
}

function normalizeTurn(value: unknown): LocalTurn {
  const record = asRecord(value);
  const timestamp = typeof record?.createdAt === 'string' ? record.createdAt : new Date().toISOString();

  return {
    id: typeof record?.id === 'string' ? record.id : '',
    userMessage: typeof record?.userMessage === 'string' ? record.userMessage : '',
    kind:
      record?.kind === 'orchestrator' || record?.kind === 'dispatch' || record?.kind === 'system'
        ? record.kind
        : 'user',
    originTurnId: typeof record?.originTurnId === 'string' ? record.originTurnId : undefined,
    dispatchRound:
      typeof record?.dispatchRound === 'number' && Number.isFinite(record.dispatchRound)
        ? Math.max(0, Math.floor(record.dispatchRound))
        : undefined,
    attachments: Array.isArray(record?.attachments) ? record.attachments.map(normalizeAttachment).filter(Boolean) : [],
    backendPrompt: normalizeBackendPrompt(record?.backendPrompt),
    mentionedAgentIds: Array.isArray(record?.mentionedAgentIds)
      ? record.mentionedAgentIds.filter((agent): agent is string => typeof agent === 'string')
      : [],
    targetAgentIds: Array.isArray(record?.targetAgentIds)
      ? record.targetAgentIds.filter((agent): agent is string => typeof agent === 'string')
      : [],
    dispatches: Array.isArray(record?.dispatches)
      ? record.dispatches.flatMap((value) => {
          const dispatch = asRecord(value);
          if (!dispatch) return [];
          const agentName = typeof dispatch.agentName === 'string' ? dispatch.agentName : '';
          const instruction = typeof dispatch.instruction === 'string' ? dispatch.instruction : '';
          if (!agentName || !instruction) return [];
          return {
            agentName,
            title: typeof dispatch.title === 'string' ? dispatch.title : '继续处理',
            instruction,
          };
        })
      : [],
    runs: Array.isArray(record?.runs) ? record.runs.map(normalizeRun).filter(Boolean) : [],
    createdAt: timestamp,
    pinnedContextAt: typeof record?.pinnedContextAt === 'string' ? record.pinnedContextAt : undefined,
  };
}

function normalizeBackendPrompt(value: unknown): BackendPromptDebug | undefined {
  const record = asRecord(value);
  if (!record || typeof record.prompt !== 'string') return undefined;
  return {
    agents: Array.isArray(record.agents)
      ? record.agents.filter((agent): agent is string => typeof agent === 'string')
      : [],
    prompt: record.prompt,
    userPrompt: typeof record.userPrompt === 'string' ? record.userPrompt : '',
    attachments: Array.isArray(record.attachments) ? record.attachments.map(normalizeAttachment).filter(Boolean) : [],
    agentSnapshots: Array.isArray(record.agentSnapshots)
      ? record.agentSnapshots.map(normalizeAgentPromptSnapshot).filter(Boolean)
      : [],
  };
}

function normalizeAttachment(value: unknown) {
  const record = asRecord(value);
  if (!record || typeof record.id !== 'string' || typeof record.name !== 'string' || typeof record.path !== 'string') {
    return null;
  }
  return {
    id: record.id,
    name: record.name,
    path: record.path,
    size: typeof record.size === 'number' && Number.isFinite(record.size) ? record.size : 0,
    mimeType: typeof record.mimeType === 'string' ? record.mimeType : '',
    url: typeof record.url === 'string' ? record.url : undefined,
    uploadedAt: typeof record.uploadedAt === 'string' ? record.uploadedAt : undefined,
  };
}

function normalizeAgentPromptSnapshot(value: unknown): AgentPromptSnapshot | null {
  const record = asRecord(value);
  if (!record || typeof record.agentId !== 'string' || typeof record.baseAgentId !== 'string') return null;
  const promptParts = asRecord(record.promptParts);
  return {
    agentId: record.agentId,
    baseAgentId: record.baseAgentId,
    name: typeof record.name === 'string' ? record.name : record.agentId,
    provider:
      record.provider === 'codex' ||
      record.provider === 'claude' ||
      record.provider === 'opencode' ||
      record.provider === 'openai' ||
      record.provider === 'local'
        ? record.provider
        : undefined,
    runtime: typeof record.runtime === 'string' ? record.runtime : undefined,
    finalSystemPrompt: typeof record.finalSystemPrompt === 'string' ? record.finalSystemPrompt : '',
    finalPrompt: typeof record.finalPrompt === 'string' ? record.finalPrompt : '',
    promptParts: {
      platform: typeof promptParts?.platform === 'string' ? promptParts.platform : '',
      everyTurn: typeof promptParts?.everyTurn === 'string' ? promptParts.everyTurn : '',
      customAgent: typeof promptParts?.customAgent === 'string' ? promptParts.customAgent : '',
      userMessage: typeof promptParts?.userMessage === 'string' ? promptParts.userMessage : '',
    },
    enabledTools: Array.isArray(record.enabledTools)
      ? record.enabledTools.filter((tool): tool is string => typeof tool === 'string')
      : [],
    permissionBoundary:
      record.permissionBoundary === 'read-only' ||
      record.permissionBoundary === 'workspace-write' ||
      record.permissionBoundary === 'full-access'
        ? record.permissionBoundary
        : undefined,
  };
}

function normalizeRun(value: unknown): AgentRunView {
  const record = asRecord(value);
  const timestamp = typeof record?.createdAt === 'string' ? record.createdAt : new Date().toISOString();

  return {
    runId: typeof record?.runId === 'string' ? record.runId : '',
    agent: typeof record?.agent === 'string' ? record.agent : 'agent',
    content: typeof record?.content === 'string' ? record.content : '',
    thoughtContent: typeof record?.thoughtContent === 'string' ? record.thoughtContent : '',
    activeThoughtContent: '',
    events: Array.isArray(record?.events) ? record.events : [],
    permissions: Array.isArray(record?.permissions)
      ? record.permissions.flatMap((value) => {
          const permission = asRecord(value);
          const request = asRecord(permission?.request);
          if (!permission || !request || typeof request.requestId !== 'string') return [];
          return {
            request: {
              requestId: request.requestId,
              title: typeof request.title === 'string' ? request.title : 'Permission request',
              description: typeof request.description === 'string' ? request.description : undefined,
              toolName: typeof request.toolName === 'string' ? request.toolName : undefined,
              command: typeof request.command === 'string' ? request.command : undefined,
              path: typeof request.path === 'string' ? request.path : undefined,
              expiresAt: typeof request.expiresAt === 'string' ? request.expiresAt : undefined,
              risk:
                request.risk === 'low' || request.risk === 'medium' || request.risk === 'high'
                  ? request.risk
                  : 'medium',
              options: Array.isArray(request.options)
                ? request.options.filter((option) => {
                    const optionRecord = asRecord(option);
                    return optionRecord?.id === 'approve' || optionRecord?.id === 'deny';
                  })
                : [
                    { id: 'approve', label: '允许' },
                    { id: 'deny', label: '拒绝' },
                  ],
            },
            resolution: asRecord(permission.resolution),
            status:
              permission.status === 'pending' ||
              permission.status === 'approved' ||
              permission.status === 'denied'
                ? permission.status
                : 'pending',
          };
        })
      : [],
    status:
      record?.status === 'running' ||
      record?.status === 'done' ||
      record?.status === 'error' ||
      record?.status === 'cancelled'
        ? record.status
        : 'done',
    createdAt: timestamp,
    updatedAt: typeof record?.updatedAt === 'string' ? record.updatedAt : timestamp,
    pinnedContextAt: typeof record?.pinnedContextAt === 'string' ? record.pinnedContextAt : undefined,
  };
}

function compactSession(session: ChatSession): ChatSession {
  return {
    ...session,
    turns: session.turns.map((turn) => ({
      ...turn,
      backendPrompt: compactBackendPrompt(turn.backendPrompt),
      runs: turn.runs.map((run) => ({
        ...run,
        content: truncateText(run.content, MAX_COMPACT_RUN_TEXT),
        thoughtContent: truncateText(run.thoughtContent, MAX_COMPACT_RUN_TEXT),
        activeThoughtContent: '',
        events: [],
      })),
    })),
  };
}

function minimizeSession(session: ChatSession): ChatSession {
  return {
    ...compactSession(session),
    files: [],
    turns: session.turns.slice(-20).map((turn) => ({
      ...turn,
      backendPrompt: undefined,
      diffCard: undefined,
      runs: turn.runs.map((run) => ({
        ...run,
        content: truncateText(run.content, MAX_MINIMAL_RUN_TEXT),
        thoughtContent: truncateText(run.thoughtContent, MAX_MINIMAL_RUN_TEXT),
        activeThoughtContent: '',
        events: [],
        permissions: run.permissions.filter((permission) => permission.status === 'pending'),
      })),
    })),
  };
}

function sessionShell(session: ChatSession): ChatSession {
  return {
    ...session,
    turns: [],
    files: [],
    filesUpdatedAt: undefined,
    filesTruncated: false,
  };
}

function compactBackendPrompt(prompt: BackendPromptDebug | undefined): BackendPromptDebug | undefined {
  if (!prompt) return undefined;
  return {
    ...prompt,
    prompt: truncateText(prompt.prompt, MAX_COMPACT_PROMPT_TEXT),
    userPrompt: truncateText(prompt.userPrompt, MAX_COMPACT_PROMPT_TEXT),
    agentSnapshots: prompt.agentSnapshots.map((snapshot) => ({
      ...snapshot,
      finalSystemPrompt: truncateText(snapshot.finalSystemPrompt, MAX_COMPACT_PROMPT_TEXT),
      finalPrompt: truncateText(snapshot.finalPrompt, MAX_COMPACT_PROMPT_TEXT),
      promptParts: {
        platform: truncateText(snapshot.promptParts.platform, MAX_COMPACT_PROMPT_TEXT),
        everyTurn: truncateText(snapshot.promptParts.everyTurn, MAX_COMPACT_PROMPT_TEXT),
        customAgent: truncateText(snapshot.promptParts.customAgent, MAX_COMPACT_PROMPT_TEXT),
        userMessage: truncateText(snapshot.promptParts.userMessage, MAX_COMPACT_PROMPT_TEXT),
      },
    })),
  };
}

function truncateText(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength)}\n\n[内容过长，已在本地缓存中截断]`;
}

function isStorageQuotaError(error: unknown) {
  return error instanceof DOMException && (
    error.name === 'QuotaExceededError' ||
    error.name === 'NS_ERROR_DOM_QUOTA_REACHED'
  );
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function normalizeAgentId(agentId: string) {
  return agentId === 'gemini' ? 'opencode' : agentId;
}

function isCustomAgentId(agentId: string) {
  return /^custom_agent_[a-zA-Z0-9_-]+$/.test(agentId);
}

function clampInteger(value: unknown, min: number, max: number, fallback: number) {
  const number = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback;
  return Math.max(min, Math.min(max, number));
}
