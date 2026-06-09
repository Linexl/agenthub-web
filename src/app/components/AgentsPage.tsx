import { ChangeEvent, useEffect, useMemo, useRef } from 'react';
import {
  Bot,
  Check,
  Copy,
  FileText,
  KeyRound,
  Pencil,
  Lock,
  PenLine,
  Plus,
  Save,
  Terminal,
  Trash2,
} from 'lucide-react';
import { AGENTS, DEFAULT_AGENT_ID, createId, getDefaultAgentId } from '../agenthub';
import type { AgentOption, CustomAgent, SettingsState } from '../types';
import { MOCK_AGENT_TOOL_IDS } from '../agentTools';
import {
  CustomAgentAvatar,
  customAgentAvatarColors,
  customAgentAvatarIcons,
  getCustomAgentAvatarIcon,
} from './AgentAvatar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from './ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import type { AgentSelection } from '../types';
import { BaseAgentLogo } from './BaseAgentLogo';

type AgentsPageProps = {
  settings: SettingsState;
  customAgents: CustomAgent[];
  selection: AgentSelection;
  onCustomAgentsChange: (agents: CustomAgent[]) => void;
  onSelectionChange: (selection: AgentSelection) => void;
  onSettingsChange: (patch: Partial<SettingsState>) => void;
};

function findBaseAgent(id: string): AgentOption {
  return AGENTS.find((agent) => agent.id === id) || AGENTS[0];
}

const MOCK_AGENT_TOOLS = [
  { id: 'read-files', label: '读取文件', description: '浏览工作区内容', icon: FileText },
  { id: 'write-files', label: '写入文件', description: '创建或修改文件', icon: PenLine },
  { id: 'run-shell', label: '运行命令', description: '执行项目命令', icon: Terminal },
  { id: 'request-approval', label: '权限申请', description: '发起操作确认', icon: KeyRound },
].filter((tool) => MOCK_AGENT_TOOL_IDS.includes(tool.id));

function permissionLabel(permission?: AgentOption['permissionBoundary']) {
  if (permission === 'full-access') return '完整访问';
  if (permission === 'workspace-write') return '工作区写入';
  return '只读';
}

type AvatarConfig = {
  name: string;
  avatarIcon: string;
  avatarColor: string;
};

export function AgentsPage({
  settings,
  customAgents,
  selection,
  onCustomAgentsChange,
  onSelectionChange,
  onSettingsChange,
}: AgentsPageProps) {
  const selectedOrchestrator = settings.debugMode && selection.type === 'orchestrator';
  const selectedCustomAgent = selection.type === 'custom'
    ? customAgents.find((agent) => agent.id === selection.id)
    : undefined;
  const selectedBaseAgent = selection.type === 'base'
    ? findBaseAgent(selection.id)
    : findBaseAgent(selectedCustomAgent?.baseAgentId || settings.orchestrator.baseAgentId || AGENTS[0].id);
  const selectedAgentName = selectedCustomAgent?.name || selectedBaseAgent.name;
  const selectedAgentDescription = selectedCustomAgent?.description || selectedBaseAgent.description;
  const selectedTools = MOCK_AGENT_TOOL_IDS;
  const selectedAgentId = selectedCustomAgent?.id || selectedBaseAgent.id;

  const defaultAgentId = getDefaultAgentId(settings.selectedAgents);
  const customAgentsByBase = useMemo(() => {
    return customAgents.reduce<Record<string, CustomAgent[]>>((groups, agent) => {
      groups[agent.baseAgentId] = [...(groups[agent.baseAgentId] || []), agent];
      return groups;
    }, {});
  }, [customAgents]);

  function setDefaultAgent(agentId: string) {
    onSettingsChange({ selectedAgents: [agentId] });
  }

  function createCustomAgent(baseAgentId = selectedOrchestrator ? AGENTS[0].id : selectedBaseAgent.id) {
    const baseAgent = findBaseAgent(baseAgentId);
    const timestamp = new Date().toISOString();
    const agent: CustomAgent = {
      id: createId('custom_agent'),
      baseAgentId,
      name: `${baseAgent.name} 专家`,
      description: `基于 ${baseAgent.name} 的自定义 Agent。`,
      avatarIcon: customAgentAvatarIcons[customAgents.length % customAgentAvatarIcons.length].id,
      avatarColor: customAgentAvatarColors[customAgents.length % customAgentAvatarColors.length],
      systemPrompt: '',
      enabledTools: [...MOCK_AGENT_TOOL_IDS],
      defaultSelected: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    onCustomAgentsChange([agent, ...customAgents]);
    onSelectionChange({ type: 'custom', id: agent.id });
  }

  function duplicateBaseAgent(baseAgentId: string) {
    createCustomAgent(baseAgentId);
  }

  function patchCustomAgent(agentId: string, patch: Partial<CustomAgent>) {
    onCustomAgentsChange(customAgents.map((agent) =>
      agent.id === agentId
        ? { ...agent, ...patch, updatedAt: new Date().toISOString() }
        : agent,
    ));
  }

  function changeCustomAgentBase(agentId: string, baseAgentId: string) {
    const baseAgent = findBaseAgent(baseAgentId);

    onCustomAgentsChange(customAgents.map((agent) => {
      if (agent.id !== agentId) return agent;

      return {
        ...agent,
        baseAgentId: baseAgent.id,
        enabledTools: [...MOCK_AGENT_TOOL_IDS],
        updatedAt: new Date().toISOString(),
      };
    }));
  }

  function deleteCustomAgent(agentId: string) {
    const next = customAgents.filter((agent) => agent.id !== agentId);
    onCustomAgentsChange(next);
    if (defaultAgentId === agentId) {
      onSettingsChange({ selectedAgents: [DEFAULT_AGENT_ID] });
    }
    onSelectionChange(next[0] ? { type: 'custom', id: next[0].id } : { type: 'base', id: AGENTS[0].id });
  }

  function patchOrchestrator(patch: Partial<SettingsState['orchestrator']>) {
    onSettingsChange({
      orchestrator: {
        ...settings.orchestrator,
        ...patch,
      },
    });
  }

  return (
    <main className="flex h-screen min-w-0 flex-1 flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-border px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-purple-600">
            <Bot className="h-4 w-4 text-white" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Agents</h2>
          </div>
        </div>
      </header>

      <div className={`grid min-h-0 flex-1 gap-6 overflow-hidden px-6 py-6 ${
        selectedOrchestrator ? 'grid-cols-1' : 'grid-cols-[minmax(0,1fr)_320px]'
      }`}
      >
        <section className="min-h-0 overflow-auto">
          <div className="mx-auto max-w-4xl space-y-4">
            {selectedOrchestrator ? (
              <OrchestratorConfigPanel
                settings={settings}
                onPatch={patchOrchestrator}
              />
            ) : (
              <>
                <div className="rounded-xl border border-border bg-card p-4">
              <div className="mb-4 flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  {selectedCustomAgent ? (
                    <AvatarPicker
                      agent={selectedCustomAgent}
                      onPatch={(patch) => patchCustomAgent(selectedCustomAgent.id, patch)}
                    />
                  ) : (
                    <BaseAgentLogo
                      agentId={selectedBaseAgent.id}
                      className="h-12 w-12 rounded-xl"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-lg font-semibold">{selectedAgentName}</h3>
                      <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                        {selectedCustomAgent ? '自定义' : '内置'}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{selectedAgentDescription}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDefaultAgent(selectedAgentId)}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      defaultAgentId === selectedAgentId
                        ? 'bg-blue-50 text-blue-600'
                        : 'border border-border hover:bg-accent'
                    }`}
                  >
                    {defaultAgentId === selectedAgentId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    {defaultAgentId === selectedAgentId ? '默认 Agent' : '设为默认'}
                  </button>
                  {!selectedCustomAgent ? (
                    <button
                      type="button"
                      onClick={() => duplicateBaseAgent(selectedBaseAgent.id)}
                      className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium transition-colors hover:bg-accent"
                    >
                      <Copy className="h-4 w-4" />
                      基于它创建
                    </button>
                  ) : null}
                </div>
              </div>

              {selectedCustomAgent ? (
                <div className="grid gap-4">
                  <label className="block">
                    <span className="mb-1 block text-xs text-muted-foreground">基础 Agent</span>
                    <Select
                      value={selectedCustomAgent.baseAgentId}
                      onValueChange={(value) => changeCustomAgentBase(selectedCustomAgent.id, value)}
                    >
                      <SelectTrigger className="!h-14 bg-input-background py-2">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {AGENTS.map((agent) => (
                          <SelectItem key={agent.id} value={agent.id} className="py-2.5">
                            <span className="flex min-w-0 items-center gap-2">
                              <BaseAgentLogo agentId={agent.id} className="h-7 w-7 rounded-md" />
                              <span className="flex min-w-0 flex-col items-start leading-relaxed">
                                <span className="font-medium">{agent.name}</span>
                                <span className="line-clamp-1 text-xs text-muted-foreground">{agent.description}</span>
                              </span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs text-muted-foreground">名称</span>
                    <input
                      value={selectedCustomAgent.name}
                      onChange={(event) => patchCustomAgent(selectedCustomAgent.id, { name: event.target.value })}
                      className="h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs text-muted-foreground">描述</span>
                    <AutoGrowTextarea
                      value={selectedCustomAgent.description}
                      onChange={(value) => patchCustomAgent(selectedCustomAgent.id, { description: value })}
                      minRows={1}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs text-muted-foreground">System Prompt</span>
                    <AutoGrowTextarea
                      value={selectedCustomAgent.systemPrompt}
                      onChange={(value) => patchCustomAgent(selectedCustomAgent.id, { systemPrompt: value })}
                      placeholder="描述这个 Agent 的角色、工作方式、输出偏好和约束..."
                      minRows={6}
                    />
                  </label>
                </div>
              ) : (
                <div className="rounded-lg border border-border bg-muted/50 p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                    <Lock className="h-4 w-4" />
                    基础 Agent 不可直接编辑
                  </div>
                  <p className="text-sm text-muted-foreground">
                    基础 Agent 定义 provider、runtime、默认 System Prompt、工具能力和权限边界。可以基于它创建自定义 Agent。
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">工具能力</h3>
                  <p className="mt-1 text-sm text-muted-foreground">当前使用统一 mock 能力，所有 Agent 默认启用。</p>
                </div>
                <span className="rounded bg-muted px-2 py-1 text-xs text-muted-foreground">
                  {permissionLabel(selectedBaseAgent.permissionBoundary)}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {MOCK_AGENT_TOOLS.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      disabled
                      className="flex min-h-14 cursor-default items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-left text-sm text-blue-700"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white text-blue-600 shadow-sm">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-medium">{tool.label}</span>
                          <span className="block text-xs text-blue-600/75">{tool.description}</span>
                        </span>
                      </span>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedCustomAgent ? (
              <div className="flex justify-between">
                <button
                  type="button"
                  onClick={() => deleteCustomAgent(selectedCustomAgent.id)}
                  className="flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                  删除 Agent
                </button>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Save className="h-4 w-4" />
                  已自动保存到本地
                </div>
              </div>
            ) : null}
              </>
            )}
          </div>
        </section>

        {selectedOrchestrator ? null : (
        <aside className="min-h-0 overflow-auto">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="mb-4">
              <h3 className="text-sm font-semibold">运行配置预览</h3>
              <p className="mt-1 text-sm text-muted-foreground">用于确认当前 Agent 的基础身份和 mock 工具能力。</p>
            </div>
            <div className="space-y-3">
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <div className="flex items-center gap-3">
                  {selectedCustomAgent ? (
                    <CustomAgentAvatar
                      agent={selectedCustomAgent}
                      className="h-10 w-10 rounded-lg"
                      iconClassName="h-4 w-4 text-white"
                    />
                  ) : (
                    <BaseAgentLogo agentId={selectedBaseAgent.id} className="h-10 w-10 rounded-lg" />
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{selectedAgentName}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      基于 {selectedBaseAgent.name}
                    </div>
                  </div>
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium">工具能力</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">Mock 数据，全部启用</div>
                  </div>
                  <span className="rounded-full bg-green-50 px-2 py-1 text-xs font-medium text-green-700">
                    {selectedTools.length}/{MOCK_AGENT_TOOLS.length}
                  </span>
                </div>
                <div className="grid gap-2">
                  {MOCK_AGENT_TOOLS.map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <div key={tool.id} className="flex items-center justify-between rounded-md bg-muted/60 px-2.5 py-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="truncate">{tool.label}</span>
                        </span>
                        <Check className="h-4 w-4 shrink-0 text-green-600" />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {Object.keys(customAgentsByBase).length > 0 ? (
              <div className="mt-6">
                <h3 className="mb-2 text-sm font-semibold">自定义分布</h3>
                <div className="space-y-2">
                  {AGENTS.map((agent) => (
                    <div key={agent.id} className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm">
                      <span>{agent.name}</span>
                      <span className="text-muted-foreground">{customAgentsByBase[agent.id]?.length || 0}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </aside>
        )}
      </div>
    </main>
  );
}

function OrchestratorConfigPanel({
  settings,
  onPatch,
}: {
  settings: SettingsState;
  onPatch: (patch: Partial<SettingsState['orchestrator']>) => void;
}) {
  const orchestratorAvatar = {
    name: 'Orchestrator',
    avatarIcon: settings.orchestrator.avatarIcon,
    avatarColor: settings.orchestrator.avatarColor,
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-4 flex items-start gap-3">
        <AvatarPicker agent={orchestratorAvatar} onPatch={onPatch} />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-lg font-semibold">Orchestrator</h3>
            <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">内置调度</span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">配置群聊模式下的调度 Agent 和防无限调度限制。</p>
        </div>
      </div>

      <div className="grid gap-4">
        <label className="block">
          <span className="mb-1 block text-xs text-muted-foreground">基础 Agent</span>
          <Select
            value={settings.orchestrator.baseAgentId}
            onValueChange={(value) => onPatch({ baseAgentId: value })}
          >
            <SelectTrigger className="!h-14 bg-input-background py-2" aria-label="Orchestrator 基础 Agent">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AGENTS.map((agent) => (
                <SelectItem key={agent.id} value={agent.id} className="py-2.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <BaseAgentLogo agentId={agent.id} className="h-7 w-7 rounded-md" />
                    <span className="flex min-w-0 flex-col items-start leading-relaxed">
                      <span className="font-medium">{agent.name}</span>
                      <span className="line-clamp-1 text-xs text-muted-foreground">{agent.description}</span>
                    </span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-muted-foreground">System Prompt</span>
          <AutoGrowTextarea
            value={settings.orchestrator.systemPrompt}
            onChange={(value) => onPatch({ systemPrompt: value })}
            minRows={7}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">最大调度轮数</span>
            <input
              type="number"
              min={1}
              max={8}
              value={settings.orchestrator.maxDispatchRounds}
              onChange={(event) => onPatch({ maxDispatchRounds: clampSettingNumber(event.target.value, 1, 8) })}
              className="h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">同 Agent 最大调度次数</span>
            <input
              type="number"
              min={1}
              max={8}
              value={settings.orchestrator.maxDispatchesPerAgent}
              onChange={(event) => onPatch({ maxDispatchesPerAgent: clampSettingNumber(event.target.value, 1, 8) })}
              className="h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
        </div>
      </div>
    </div>
  );
}

function clampSettingNumber(value: string, min: number, max: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return min;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function AutoGrowTextarea({
  value,
  onChange,
  placeholder,
  minRows = 1,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minRows?: number;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    resizeTextarea(textareaRef.current);
  }, [value]);

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    onChange(event.target.value);
    resizeTextarea(event.target);
  }

  return (
    <textarea
      ref={textareaRef}
      value={value}
      onChange={handleChange}
      placeholder={placeholder}
      rows={minRows}
      className="w-full resize-none overflow-hidden rounded-lg border border-border bg-input-background px-3 py-2 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-ring"
    />
  );
}

function resizeTextarea(textarea: HTMLTextAreaElement | null) {
  if (!textarea) return;
  textarea.style.height = 'auto';
  textarea.style.height = `${textarea.scrollHeight}px`;
}

function AvatarPicker({
  agent,
  onPatch,
}: {
  agent: AvatarConfig;
  onPatch: (patch: Pick<Partial<AvatarConfig>, 'avatarIcon' | 'avatarColor'>) => void;
}) {
  const PreviewIcon = getCustomAgentAvatarIcon(agent.avatarIcon);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative rounded-xl outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          aria-label="设置头像"
          title="设置头像"
        >
          <CustomAgentAvatar
            agent={agent}
            className="h-12 w-12 rounded-xl"
            iconClassName="h-5 w-5 text-white"
          />
          <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-background bg-background text-muted-foreground shadow-sm">
            <Pencil className="h-3 w-3" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[320px] p-3">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${agent.avatarColor}`}>
              <PreviewIcon className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium">头像</div>
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs text-muted-foreground">图标</div>
            <div className="grid grid-cols-6 gap-2">
              {customAgentAvatarIcons.map((item) => {
                const Icon = item.icon;
                const selected = agent.avatarIcon === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    aria-label={item.label}
                    onClick={() => onPatch({ avatarIcon: item.id })}
                    className={`flex aspect-square items-center justify-center rounded-lg border text-muted-foreground transition-colors hover:bg-accent ${
                      selected ? 'border-blue-500 bg-blue-50 text-blue-600 ring-2 ring-blue-100' : 'border-border'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs text-muted-foreground">颜色</div>
            <div className="flex flex-wrap gap-2">
              {customAgentAvatarColors.map((color) => {
                const selected = agent.avatarColor === color;
                const Icon = getCustomAgentAvatarIcon(agent.avatarIcon);
                return (
                  <button
                    key={color}
                    type="button"
                    title="选择头像颜色"
                    aria-label="选择头像颜色"
                    onClick={() => onPatch({ avatarColor: color })}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br ${color} ${
                      selected ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-background' : ''
                    }`}
                  >
                    <Icon className="h-4 w-4 text-white" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
