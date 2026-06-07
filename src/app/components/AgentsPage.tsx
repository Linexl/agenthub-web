import { useMemo } from 'react';
import {
  Atom,
  Bot,
  Brain,
  Check,
  Code,
  Copy,
  Cpu,
  FileText,
  FlaskConical,
  Lock,
  LucideIcon,
  MessagesSquare,
  Plus,
  Rocket,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Wrench,
} from 'lucide-react';
import { AGENTS, createId } from '../agenthub';
import type { AgentOption, CustomAgent, SettingsState } from '../types';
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

const avatarColors = [
  'from-blue-500 to-purple-600',
  'from-purple-500 to-pink-500',
  'from-emerald-500 to-teal-600',
  'from-orange-500 to-red-500',
  'from-indigo-500 to-blue-600',
  'from-cyan-500 to-blue-600',
  'from-rose-500 to-orange-500',
  'from-lime-500 to-emerald-600',
];

const avatarIcons: Array<{ id: string; label: string; icon: LucideIcon }> = [
  { id: 'sparkles', label: '通用专家', icon: Sparkles },
  { id: 'brain', label: '推理分析', icon: Brain },
  { id: 'code', label: '代码工程', icon: Code },
  { id: 'bot', label: '自动助手', icon: Bot },
  { id: 'messages', label: '对话协作', icon: MessagesSquare },
  { id: 'target', label: '目标规划', icon: Target },
  { id: 'wrench', label: '工具执行', icon: Wrench },
  { id: 'file-text', label: '文档处理', icon: FileText },
  { id: 'flask', label: '实验研究', icon: FlaskConical },
  { id: 'cpu', label: '模型运行', icon: Cpu },
  { id: 'rocket', label: '快速交付', icon: Rocket },
  { id: 'atom', label: '知识探索', icon: Atom },
];

function findBaseAgent(id: string): AgentOption {
  return AGENTS.find((agent) => agent.id === id) || AGENTS[0];
}

function toolLabel(tool: string) {
  const labels: Record<string, string> = {
    'read-files': '读取文件',
    'write-files': '写入文件',
    'run-shell': '运行命令',
    'apply-patch': '应用补丁',
    'request-approval': '权限申请',
  };
  return labels[tool] || tool;
}

function permissionLabel(permission?: AgentOption['permissionBoundary']) {
  if (permission === 'full-access') return '完整访问';
  if (permission === 'workspace-write') return '工作区写入';
  return '只读';
}

function getAvatarIcon(iconId?: string) {
  return avatarIcons.find((item) => item.id === iconId)?.icon || Sparkles;
}

function AgentAvatar({
  iconId,
  color,
  className,
  iconClassName,
}: {
  iconId?: string;
  color?: string;
  className: string;
  iconClassName: string;
}) {
  const Icon = getAvatarIcon(iconId);
  return (
    <div className={`flex shrink-0 items-center justify-center bg-gradient-to-br ${color || avatarColors[0]} ${className}`}>
      <Icon className={iconClassName} />
    </div>
  );
}

export function AgentsPage({
  settings,
  customAgents,
  selection,
  onCustomAgentsChange,
  onSelectionChange,
  onSettingsChange,
}: AgentsPageProps) {
  const selectedCustomAgent = selection.type === 'custom'
    ? customAgents.find((agent) => agent.id === selection.id)
    : undefined;
  const selectedBaseAgent = selection.type === 'base'
    ? findBaseAgent(selection.id)
    : findBaseAgent(selectedCustomAgent?.baseAgentId || AGENTS[0].id);
  const selectedAgentName = selectedCustomAgent?.name || selectedBaseAgent.name;
  const selectedAgentDescription = selectedCustomAgent?.description || selectedBaseAgent.description;
  const selectedTools = selectedCustomAgent?.enabledTools || selectedBaseAgent.defaultTools || [];
  const selectedRuntimeId = selectedBaseAgent.id;

  const selectedAgentIds = useMemo(() => new Set(settings.selectedAgents), [settings.selectedAgents]);
  const customAgentsByBase = useMemo(() => {
    return customAgents.reduce<Record<string, CustomAgent[]>>((groups, agent) => {
      groups[agent.baseAgentId] = [...(groups[agent.baseAgentId] || []), agent];
      return groups;
    }, {});
  }, [customAgents]);

  function updateSelectedAgents(agentId: string, enabled: boolean) {
    if (!enabled) return;
    onSettingsChange({ selectedAgents: [agentId] });
  }

  function createCustomAgent(baseAgentId = selectedBaseAgent.id) {
    const baseAgent = findBaseAgent(baseAgentId);
    const timestamp = new Date().toISOString();
    const agent: CustomAgent = {
      id: createId('custom_agent'),
      baseAgentId,
      name: `${baseAgent.name} 专家`,
      description: `基于 ${baseAgent.name} 的自定义 Agent。`,
      avatarIcon: avatarIcons[customAgents.length % avatarIcons.length].id,
      avatarColor: avatarColors[customAgents.length % avatarColors.length],
      systemPrompt: '',
      enabledTools: baseAgent.defaultTools || [],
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
    const availableTools = baseAgent.availableTools || [];

    onCustomAgentsChange(customAgents.map((agent) => {
      if (agent.id !== agentId) return agent;

      const enabledTools = agent.enabledTools.filter((tool) => availableTools.includes(tool));
      return {
        ...agent,
        baseAgentId: baseAgent.id,
        enabledTools: enabledTools.length > 0 ? enabledTools : baseAgent.defaultTools || [],
        updatedAt: new Date().toISOString(),
      };
    }));
  }

  function deleteCustomAgent(agentId: string) {
    const next = customAgents.filter((agent) => agent.id !== agentId);
    onCustomAgentsChange(next);
    onSettingsChange({ selectedAgents: settings.selectedAgents.filter((id) => id !== agentId) });
    onSelectionChange(next[0] ? { type: 'custom', id: next[0].id } : { type: 'base', id: AGENTS[0].id });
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
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => createCustomAgent()}
            className="flex items-center gap-2 rounded-lg bg-blue-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-600"
          >
            <Plus className="h-4 w-4" />
            新建 Agent
          </button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_320px] gap-6 overflow-hidden px-6 py-6">
        <section className="min-h-0 overflow-auto">
          <div className="mx-auto max-w-4xl space-y-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="mb-4 flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  {selectedCustomAgent ? (
                    <AgentAvatar
                      iconId={selectedCustomAgent.avatarIcon}
                      color={selectedCustomAgent.avatarColor}
                      className="h-12 w-12 rounded-xl"
                      iconClassName="h-5 w-5 text-white"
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
                    <p className="mt-1 text-sm text-muted-foreground">{selectedAgentDescription}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {!selectedCustomAgent ? (
                    <button
                      type="button"
                      onClick={() => updateSelectedAgents(selectedRuntimeId, !selectedAgentIds.has(selectedRuntimeId))}
                      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                        selectedAgentIds.has(selectedRuntimeId)
                          ? 'bg-blue-50 text-blue-600'
                          : 'border border-border hover:bg-accent'
                      }`}
                    >
                      {selectedAgentIds.has(selectedRuntimeId) ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      {selectedAgentIds.has(selectedRuntimeId) ? '默认 Agent' : '设为默认'}
                    </button>
                  ) : null}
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
                    <input
                      value={selectedCustomAgent.description}
                      onChange={(event) => patchCustomAgent(selectedCustomAgent.id, { description: event.target.value })}
                      className="h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                    />
                  </label>
                  <div className="grid gap-3">
                    <div>
                      <div className="mb-2 text-xs text-muted-foreground">头像图标</div>
                      <div className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-12">
                        {avatarIcons.map((item) => {
                          const Icon = item.icon;
                          const selected = selectedCustomAgent.avatarIcon === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              title={item.label}
                              aria-label={item.label}
                              onClick={() => patchCustomAgent(selectedCustomAgent.id, { avatarIcon: item.id })}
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
                      <div className="mb-2 text-xs text-muted-foreground">头像颜色</div>
                      <div className="flex flex-wrap gap-2">
                        {avatarColors.map((color) => {
                          const selected = selectedCustomAgent.avatarColor === color;
                          const Icon = getAvatarIcon(selectedCustomAgent.avatarIcon);
                          return (
                            <button
                              key={color}
                              type="button"
                              title="选择头像颜色"
                              aria-label="选择头像颜色"
                              onClick={() => patchCustomAgent(selectedCustomAgent.id, { avatarColor: color })}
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
                  <label className="block">
                    <span className="mb-1 block text-xs text-muted-foreground">System Prompt</span>
                    <textarea
                      value={selectedCustomAgent.systemPrompt}
                      onChange={(event) => patchCustomAgent(selectedCustomAgent.id, { systemPrompt: event.target.value })}
                      placeholder="描述这个 Agent 的角色、工作方式、输出偏好和约束..."
                      className="min-h-[180px] w-full resize-none rounded-lg border border-border bg-input-background px-3 py-3 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-ring"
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
                  <p className="mt-1 text-sm text-muted-foreground">自定义 Agent 只能选择基础 Agent 可用工具的子集。</p>
                </div>
                <span className="rounded bg-muted px-2 py-1 text-xs text-muted-foreground">
                  {permissionLabel(selectedBaseAgent.permissionBoundary)}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {(selectedBaseAgent.availableTools || []).map((tool) => {
                  const enabled = selectedTools.includes(tool);
                  return (
                    <button
                      key={tool}
                      type="button"
                      disabled={!selectedCustomAgent}
                      onClick={() => {
                        if (!selectedCustomAgent) return;
                        const next = enabled
                          ? selectedCustomAgent.enabledTools.filter((item) => item !== tool)
                          : [...selectedCustomAgent.enabledTools, tool];
                        patchCustomAgent(selectedCustomAgent.id, { enabledTools: next });
                      }}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                        enabled ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-border bg-background hover:bg-accent'
                      }`}
                    >
                      <span>{toolLabel(tool)}</span>
                      {enabled ? <Check className="h-4 w-4" /> : null}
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
          </div>
        </section>

        <aside className="min-h-0 overflow-auto">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="mb-4">
              <h3 className="text-sm font-semibold">运行配置预览</h3>
              <p className="mt-1 text-sm text-muted-foreground">后端运行时应解析为 AgentSnapshot。</p>
            </div>
            <div className="space-y-3">
              <div className="rounded-lg bg-muted px-3 py-2 text-xs">
                <div className="mb-1 text-muted-foreground">Base Agent</div>
                <div className="font-medium">{selectedBaseAgent.name}</div>
              </div>
              <div className="rounded-lg bg-muted px-3 py-2 text-xs">
                <div className="mb-1 text-muted-foreground">Runtime</div>
                <div className="break-all font-medium">{selectedBaseAgent.runtime}</div>
              </div>
              <div className="rounded-lg bg-muted px-3 py-2 text-xs">
                <div className="mb-1 text-muted-foreground">Provider</div>
                <div className="font-medium">{selectedBaseAgent.provider}</div>
              </div>
              <div className="rounded-lg bg-muted px-3 py-2 text-xs">
                <div className="mb-1 text-muted-foreground">Tools</div>
                <div className="flex flex-wrap gap-1">
                  {selectedTools.map((tool) => (
                    <span key={tool} className="rounded bg-background px-2 py-0.5">
                      {toolLabel(tool)}
                    </span>
                  ))}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <ShieldCheck className="h-4 w-4 text-green-600" />
                  Prompt 拼接顺序
                </div>
                <div className="space-y-2 text-xs text-muted-foreground">
                  <div>1. 平台安全规则</div>
                  <div>2. 基础 Agent 默认 System Prompt</div>
                  <div>3. 用户自定义 System Prompt</div>
                  <div>4. 会话与工作区上下文</div>
                </div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <div className="mb-1 flex items-center gap-2 font-medium">
                  <Settings className="h-4 w-4" />
                  协议提示
                </div>
                当前前端会把自定义 Agent 映射为基础 Agent id 发送，以兼容现有后端。后端支持后可直接消费自定义 Agent 快照。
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
      </div>
    </main>
  );
}
