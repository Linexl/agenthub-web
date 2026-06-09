import projectDefaults from '../../config/defaults.json';
import { normalizeApiBaseUrl } from './api';
import type { AgentOption, SettingsState } from './types';

type ProjectDefaults = {
  defaultAgentId?: unknown;
  orchestratorAgentId?: unknown;
  agents?: unknown;
  settings?: unknown;
};

const rawDefaults = projectDefaults as ProjectDefaults;

export const ORCHESTRATOR_AGENT_ID = readNonEmptyString(
  rawDefaults.orchestratorAgentId,
  'agenthub_orchestrator',
);

export const AGENTS: AgentOption[] = normalizeAgents(rawDefaults.agents);

export const DEFAULT_AGENT_ID = normalizeDefaultAgentId(rawDefaults.defaultAgentId);

export const DEFAULT_ORCHESTRATOR_SYSTEM_PROMPT =
  readNonEmptyString(asRecord(asRecord(rawDefaults.settings)?.orchestrator)?.systemPrompt, '') ||
  [
    '你是 AgentHub 群聊 Orchestrator，只负责判断当前群聊是否需要继续调度已引入的 Agent。',
    '你只能从 dispatchableAgents 中选择 Agent，不能引入新 Agent，也不能调度自己。',
    '如果当前任务已经完成或无需继续协作，返回空 dispatches。',
    '只有需要向用户展示调度说明时 display 才返回 "true"，否则返回 "false"。',
    '必须只输出 JSON，不要输出 Markdown 代码块或额外解释。',
    'JSON 结构：{"display":"true","displayMessage":"可展示给用户的简短说明","dispatches":[{"agentName":"必须匹配可调度 Agent 名称","title":"任务标题","instruction":"发给该 Agent 的具体任务"}]}',
  ].join('\n');

export const defaultSettings: SettingsState = normalizeDefaultSettings(rawDefaults.settings);

function normalizeDefaultSettings(value: unknown): SettingsState {
  const settings = asRecord(value);
  const orchestrator = asRecord(settings?.orchestrator);
  const selectedAgents = normalizeSelectedAgents(settings?.selectedAgents);
  const toolApprovalMode = settings?.toolApprovalMode === 'deny-all' ? 'deny-all' : 'allow-all';

  return {
    apiBaseUrl: normalizeApiBaseUrl(readNonEmptyString(settings?.apiBaseUrl, 'http://127.0.0.1:3001')),
    selectedAgents: selectedAgents.length > 0 ? selectedAgents : [DEFAULT_AGENT_ID],
    toolApprovalMode,
    promptEnhancementsEnabled:
      typeof settings?.promptEnhancementsEnabled === 'boolean'
        ? settings.promptEnhancementsEnabled
        : true,
    showThoughtProcess:
      typeof settings?.showThoughtProcess === 'boolean'
        ? settings.showThoughtProcess
        : false,
    debugMode: Boolean(settings?.debugMode),
    orchestrator: {
      baseAgentId: normalizeBaseAgentId(orchestrator?.baseAgentId),
      avatarIcon: readNonEmptyString(orchestrator?.avatarIcon, 'messages'),
      avatarColor: readNonEmptyString(orchestrator?.avatarColor, 'from-indigo-500 to-blue-600'),
      systemPrompt: DEFAULT_ORCHESTRATOR_SYSTEM_PROMPT,
      maxDispatchRounds: clampInteger(orchestrator?.maxDispatchRounds, 1, 8, 3),
      maxDispatchesPerAgent: clampInteger(orchestrator?.maxDispatchesPerAgent, 1, 8, 3),
    },
  };
}

function normalizeAgents(value: unknown): AgentOption[] {
  const agents = Array.isArray(value)
    ? value.flatMap((item) => {
        const record = asRecord(item);
        const id = readAgentId(record?.id);
        const name = readNonEmptyString(record?.name, id);
        const description = readNonEmptyString(record?.description, '');
        if (!id || !name || !description) return [];

        const availableTools = readStringArray(record?.availableTools);
        const defaultTools = readStringArray(record?.defaultTools).filter((tool) =>
          availableTools.length === 0 || availableTools.includes(tool),
        );

        return {
          id,
          name,
          description,
          provider: readProvider(record?.provider),
          runtime: readOptionalString(record?.runtime),
          defaultSystemPrompt: readOptionalString(record?.defaultSystemPrompt),
          availableTools,
          defaultTools,
          permissionBoundary: readPermissionBoundary(record?.permissionBoundary),
          builtIn: typeof record?.builtIn === 'boolean' ? record.builtIn : true,
          isOrchestrator: Boolean(record?.isOrchestrator),
        };
      })
    : [];

  return agents.length > 0
    ? agents
    : [
        {
          id: 'codex',
          name: 'Codex',
          description: 'OpenAI 提供的代码助手。',
          provider: 'codex',
          runtime: 'acpx/codex',
          availableTools: ['read-files', 'write-files', 'run-shell', 'apply-patch', 'request-approval'],
          defaultTools: ['read-files', 'write-files', 'run-shell', 'apply-patch'],
          permissionBoundary: 'workspace-write',
          builtIn: true,
        },
      ];
}

function normalizeSelectedAgents(value: unknown) {
  if (!Array.isArray(value)) return [];
  const defaultAgentId = value.map(readAgentId).find((agentId) => AGENTS.some((agent) => agent.id === agentId));
  return defaultAgentId ? [defaultAgentId] : [];
}

function normalizeBaseAgentId(value: unknown) {
  const agentId = readAgentId(value);
  return AGENTS.some((agent) => agent.id === agentId) ? agentId : DEFAULT_AGENT_ID;
}

function normalizeDefaultAgentId(value: unknown) {
  const agentId = readAgentId(value);
  return AGENTS.some((agent) => agent.id === agentId) ? agentId : AGENTS[0]?.id || 'codex';
}

function readAgentId(value: unknown) {
  if (typeof value !== 'string') return '';
  const normalized = value.trim().toLowerCase();
  return /^[a-z0-9_-]{1,40}$/.test(normalized) ? normalized : '';
}

function readStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim())
    : [];
}

function readProvider(value: unknown): AgentOption['provider'] {
  return value === 'codex' ||
    value === 'claude' ||
    value === 'opencode' ||
    value === 'openai' ||
    value === 'local'
    ? value
    : undefined;
}

function readPermissionBoundary(value: unknown): AgentOption['permissionBoundary'] {
  return value === 'read-only' || value === 'workspace-write' || value === 'full-access'
    ? value
    : undefined;
}

function readNonEmptyString(value: unknown, fallback: string) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function readOptionalString(value: unknown) {
  return typeof value === 'string' ? value : undefined;
}

function clampInteger(value: unknown, min: number, max: number, fallback: number) {
  const number = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback;
  return Math.max(min, Math.min(max, number));
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
