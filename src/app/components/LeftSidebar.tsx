import {
  Atom,
  Bot,
  Brain,
  CheckCircle2,
  Circle,
  Code,
  Cpu,
  FileText,
  FlaskConical,
  Home,
  LucideIcon,
  MessagesSquare,
  PlugZap,
  Plus,
  Rocket,
  Search,
  Settings,
  Sparkles,
  Target,
  Trash2,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { AGENTS } from '../agenthub';
import type { AgentOption, AgentSelection, ChatSession, ConnectionStatus, CustomAgent, SettingsState } from '../types';
import { BaseAgentLogo } from './BaseAgentLogo';

type LeftSidebarProps = {
  sessions: ChatSession[];
  activeSessionId: string;
  settings: SettingsState;
  customAgents: CustomAgent[];
  agentSelection: AgentSelection;
  connectionStatus: ConnectionStatus;
  agentsOpen: boolean;
  settingsOpen: boolean;
  onNewSession: () => void;
  onOpenSessions: () => void;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onOpenAgents: () => void;
  onSelectAgent: (selection: AgentSelection) => void;
  onOpenSettings: () => void;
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
const avatarIcons: Array<{ id: string; icon: LucideIcon }> = [
  { id: 'sparkles', icon: Sparkles },
  { id: 'brain', icon: Brain },
  { id: 'code', icon: Code },
  { id: 'bot', icon: Bot },
  { id: 'messages', icon: MessagesSquare },
  { id: 'target', icon: Target },
  { id: 'wrench', icon: Wrench },
  { id: 'file-text', icon: FileText },
  { id: 'flask', icon: FlaskConical },
  { id: 'cpu', icon: Cpu },
  { id: 'rocket', icon: Rocket },
  { id: 'atom', icon: Atom },
];

function findBaseAgent(id: string): AgentOption {
  return AGENTS.find((agent) => agent.id === id) || AGENTS[0];
}

function getAvatarIcon(iconId?: string) {
  return avatarIcons.find((item) => item.id === iconId)?.icon || Sparkles;
}

function CustomAgentAvatar({ agent }: { agent: CustomAgent }) {
  const Icon = getAvatarIcon(agent.avatarIcon);
  return (
    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${agent.avatarColor || avatarColors[0]}`}>
      <Icon className="h-4 w-4 text-white" />
    </div>
  );
}

function formatTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function statusMeta(status: ConnectionStatus) {
  switch (status) {
    case 'connected':
      return { label: '已连接', icon: CheckCircle2, className: 'text-emerald-600' };
    case 'connecting':
      return { label: '连接中', icon: PlugZap, className: 'text-amber-600' };
    case 'error':
      return { label: '连接失败', icon: WifiOff, className: 'text-red-600' };
    default:
      return { label: '未连接', icon: Circle, className: 'text-muted-foreground' };
  }
}

export function LeftSidebar({
  sessions,
  activeSessionId,
  settings,
  customAgents,
  agentSelection,
  connectionStatus,
  agentsOpen,
  settingsOpen,
  onNewSession,
  onOpenSessions,
  onSelectSession,
  onDeleteSession,
  onOpenAgents,
  onSelectAgent,
  onOpenSettings,
}: LeftSidebarProps) {
  const meta = statusMeta(connectionStatus);
  const StatusIcon = meta.icon;

  return (
    <aside className="flex h-screen w-[280px] shrink-0 flex-col border-r border-border bg-card">
      <div className="border-b border-border p-4">
        <div className="mb-4 flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-purple-600">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold leading-tight">AgentHub</h1>
            <div className={`flex items-center gap-1 text-xs ${meta.className}`}>
              <StatusIcon className="h-3.5 w-3.5" />
              <span>{meta.label}</span>
            </div>
          </div>
        </div>

        <button
          onClick={onNewSession}
          disabled={connectionStatus !== 'connected'}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          新建会话
        </button>
      </div>

      <div className="border-b border-border px-3 py-2">
        <nav className="space-y-1">
          <button
            type="button"
            onClick={onOpenSessions}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
              !settingsOpen && !agentsOpen ? 'bg-accent text-accent-foreground' : 'hover:bg-accent hover:text-accent-foreground'
            }`}
          >
            <Home className="h-4 w-4" />
            <span className="text-sm">全部会话</span>
            <span className="ml-auto rounded bg-background px-1.5 py-0.5 text-[11px] text-muted-foreground">
              {sessions.length}
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenAgents}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
              agentsOpen
                ? 'bg-accent text-accent-foreground'
                : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
            }`}
          >
            <Bot className="h-4 w-4" />
            <span className="text-sm">Agents</span>
            <span className="ml-auto rounded bg-background px-1.5 py-0.5 text-[11px] text-muted-foreground">
              {AGENTS.length + customAgents.length}
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
              settingsOpen
                ? 'bg-accent text-accent-foreground'
                : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
            }`}
          >
            <Settings className="h-4 w-4" />
            <span className="text-sm">设置</span>
          </button>
        </nav>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {!settingsOpen && !agentsOpen ? (
          <>
            <div className="border-b border-border px-4 py-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="搜索会话"
                  className="w-full rounded-lg bg-muted py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>

            <div className="p-2">
              <div className="mb-1 px-2 py-1">
                <span className="text-xs font-medium uppercase text-muted-foreground">最近会话</span>
              </div>
              <div className="space-y-1">
                {sessions.length === 0 ? (
                  <div className="px-3 py-3 text-sm text-muted-foreground">暂无会话。</div>
                ) : (
                  sessions.map((session) => (
                    <div
                      key={session.id}
                      className={`group rounded-lg transition-colors ${
                        session.id === activeSessionId ? 'bg-accent' : 'hover:bg-accent'
                      }`}
                    >
                      <div className="flex items-start gap-1 px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => onSelectSession(session.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="mb-1 flex items-start justify-between gap-2">
                            <span className="line-clamp-1 flex-1 text-sm font-medium">{session.title}</span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <div className="flex min-w-0 flex-1 items-center gap-1">
                              <Bot className="h-3 w-3 shrink-0" />
                              <span className="truncate">
                                {session.agents.map((agent) => agent.agent).join(', ') || '未选择 Agent'}
                              </span>
                            </div>
                            <span className="shrink-0">{formatTime(session.updatedAt)}</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSession(session.id)}
                          className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-background hover:text-red-600 group-hover:opacity-100"
                          title="删除会话"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        ) : agentsOpen ? (
          <div className="p-2">
            <div className="mb-1 px-2 py-1 text-xs font-medium uppercase text-muted-foreground">基础 Agents</div>
            <div className="space-y-1">
              {AGENTS.map((agent) => {
                const selected = agentSelection.type === 'base' && agentSelection.id === agent.id;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => onSelectAgent({ type: 'base', id: agent.id })}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      selected ? 'bg-accent text-accent-foreground' : 'hover:bg-accent'
                    }`}
                  >
                    <BaseAgentLogo agentId={agent.id} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{agent.name}</div>
                      <div className="line-clamp-1 text-xs text-muted-foreground">{agent.description}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mb-1 mt-4 px-2 py-1 text-xs font-medium uppercase text-muted-foreground">我的 Agents</div>
            <div className="space-y-1">
              {customAgents.length === 0 ? (
                <div className="px-3 py-3 text-sm text-muted-foreground">暂无自定义 Agent。</div>
              ) : (
                customAgents.map((agent) => {
                  const selected = agentSelection.type === 'custom' && agentSelection.id === agent.id;
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => onSelectAgent({ type: 'custom', id: agent.id })}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                        selected ? 'bg-accent text-accent-foreground' : 'hover:bg-accent'
                      }`}
                    >
                      <CustomAgentAvatar agent={agent} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{agent.name}</div>
                        <div className="line-clamp-1 text-xs text-muted-foreground">
                          基于 {findBaseAgent(agent.baseAgentId).name} 的自定义 Agent。
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
