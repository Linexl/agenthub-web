import { MouseEvent, PointerEvent, useEffect, useRef, useState } from 'react';
import {
  Bot,
  BotMessageSquare,
  CheckCircle2,
  Circle,
  Home,
  Pin,
  PinOff,
  PlugZap,
  Plus,
  Archive,
  Search,
  Settings,
  Sparkles,
  UsersRound,
  WifiOff,
  X,
} from 'lucide-react';
import { AGENTS, filterVisibleConversationAgents, summarizeConversationAgents } from '../agenthub';
import { formatRelativeTime } from '../time';
import type {
  AgentOption,
  AgentSelection,
  ChatSession,
  ConnectionStatus,
  CustomAgent,
  SettingsState,
} from '../types';
import { CustomAgentAvatar } from './AgentAvatar';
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
  onArchiveSession: (sessionId: string) => void;
  onToggleSessionPinned: (sessionId: string) => void;
  onOpenAgents: () => void;
  onSelectAgent: (selection: AgentSelection) => void;
  onOpenSettings: () => void;
};

type SessionContextMenu = {
  sessionId: string;
  x: number;
  y: number;
};

type DragState = {
  sessionId: string;
  pointerId: number;
  startX: number;
  startY: number;
  pressedAt: number;
  offsetX: number;
  armed: boolean;
  dragging: boolean;
};

function findBaseAgent(id: string): AgentOption {
  return AGENTS.find((agent) => agent.id === id) || AGENTS[0];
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
  onArchiveSession,
  onToggleSessionPinned,
  onOpenAgents,
  onSelectAgent,
  onOpenSettings,
}: LeftSidebarProps) {
  const meta = statusMeta(connectionStatus);
  const StatusIcon = meta.icon;
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [contextMenu, setContextMenu] = useState<SessionContextMenu | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const [sessionSearch, setSessionSearch] = useState('');
  const normalizedSessionSearch = sessionSearch.trim().toLocaleLowerCase();
  const visibleSessions = normalizedSessionSearch
    ? sessions.filter((session) => session.title.toLocaleLowerCase().includes(normalizedSessionSearch))
    : sessions;
  const pinnedSessions = visibleSessions.filter((session) => session.pinnedAt);
  const recentSessions = visibleSessions.filter((session) => !session.pinnedAt);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!contextMenu) return;

    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    window.addEventListener('keydown', closeMenu);
    window.addEventListener('resize', closeMenu);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('keydown', closeMenu);
      window.removeEventListener('resize', closeMenu);
    };
  }, [contextMenu]);

  function openSessionContextMenu(event: MouseEvent, sessionId: string) {
    event.preventDefault();
    setContextMenu({ sessionId, x: event.clientX, y: event.clientY });
  }

  function beginSessionPointer(event: PointerEvent, sessionId: string) {
    if (event.button !== 0 || event.pointerType === 'mouse' && event.buttons !== 1) return;
    setDragState({
      sessionId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      pressedAt: Date.now(),
      offsetX: 0,
      armed: false,
      dragging: false,
    });
  }

  function moveSessionPointer(event: PointerEvent, sessionId: string) {
    if (!dragState || dragState.sessionId !== sessionId || dragState.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - dragState.startX;
    const deltaY = event.clientY - dragState.startY;
    const longPressed = Date.now() - dragState.pressedAt >= 180;
    const shouldDrag = dragState.dragging || (longPressed && deltaX < -16 && Math.abs(deltaY) < 18);
    if (!shouldDrag) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    const offsetX = Math.min(0, Math.max(-96, deltaX));
    setDragState({
      ...dragState,
      offsetX,
      armed: offsetX <= -72,
      dragging: true,
    });
  }

  function endSessionPointer(event: PointerEvent, sessionId: string) {
    if (!dragState || dragState.sessionId !== sessionId || dragState.pointerId !== event.pointerId) return;

    if (dragState.dragging) {
      event.preventDefault();
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
      if (dragState.armed) onArchiveSession(sessionId);
    }
    setDragState(null);
  }

  function cancelSessionPointer(sessionId: string) {
    if (dragState?.sessionId === sessionId) setDragState(null);
  }

  function selectSessionFromPointer(sessionId: string) {
    if (dragState?.dragging || suppressClickRef.current) return;
    onSelectSession(sessionId);
  }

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
              !settingsOpen && !agentsOpen
                ? 'bg-accent text-accent-foreground'
                : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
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
                  value={sessionSearch}
                  onChange={(event) => setSessionSearch(event.target.value)}
                  placeholder="搜索会话"
                  className="w-full rounded-lg bg-muted py-2 pl-9 pr-9 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
                {sessionSearch ? (
                  <button
                    type="button"
                    onClick={() => setSessionSearch('')}
                    className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                    aria-label="清空搜索"
                    title="清空搜索"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="p-2">
              {visibleSessions.length === 0 ? (
                <div className="px-3 py-3 text-sm text-muted-foreground">
                  {sessions.length === 0 ? '暂无会话。' : '没有匹配的会话。'}
                </div>
              ) : (
                <div className="space-y-3">
                  {pinnedSessions.length > 0 ? (
                    <SessionListSection
                      title="置顶"
                      sessions={pinnedSessions}
                      activeSessionId={activeSessionId}
                      customAgents={customAgents}
                      nowMs={nowMs}
                      dragState={dragState}
                      onOpenContextMenu={openSessionContextMenu}
                      onPointerDown={beginSessionPointer}
                      onPointerMove={moveSessionPointer}
                      onPointerUp={endSessionPointer}
                      onPointerCancel={cancelSessionPointer}
                      onSelectSession={selectSessionFromPointer}
                    />
                  ) : null}
                  <SessionListSection
                    title="最近会话"
                    sessions={recentSessions}
                    activeSessionId={activeSessionId}
                    customAgents={customAgents}
                    nowMs={nowMs}
                    dragState={dragState}
                    onOpenContextMenu={openSessionContextMenu}
                    onPointerDown={beginSessionPointer}
                    onPointerMove={moveSessionPointer}
                    onPointerUp={endSessionPointer}
                    onPointerCancel={cancelSessionPointer}
                    onSelectSession={selectSessionFromPointer}
                    emptyText={pinnedSessions.length > 0 ? '暂无其他会话。' : undefined}
                  />
                </div>
              )}
            </div>
          </>
        ) : agentsOpen ? (
          <div className="p-2">
            {settings.debugMode ? (
              <>
                <div className="mb-1 px-2 py-1 text-xs font-medium uppercase text-muted-foreground">Orchestrator</div>
                <button
                  type="button"
                  onClick={() => onSelectAgent({ type: 'orchestrator' })}
                  className={`mb-3 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                    agentSelection.type === 'orchestrator' ? 'bg-accent text-accent-foreground' : 'hover:bg-accent'
                  }`}
                >
                  <CustomAgentAvatar
                    agent={{
                      name: 'Orchestrator',
                      avatarIcon: settings.orchestrator.avatarIcon,
                      avatarColor: settings.orchestrator.avatarColor,
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">Orchestrator</div>
                    <div className="line-clamp-1 text-xs text-muted-foreground">群聊调度 Agent</div>
                  </div>
                </button>
              </>
            ) : null}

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
                          {agent.description || `基于 ${findBaseAgent(agent.baseAgentId).name} 的自定义 Agent。`}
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
      {contextMenu ? (
        <div
          className="fixed z-50 w-32 overflow-hidden rounded-lg border border-border bg-popover py-1 text-sm text-popover-foreground shadow-lg"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              onToggleSessionPinned(contextMenu.sessionId);
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-accent"
          >
            {sessions.find((session) => session.id === contextMenu.sessionId)?.pinnedAt ? (
              <PinOff className="h-4 w-4" />
            ) : (
              <Pin className="h-4 w-4" />
            )}
            <span>{sessions.find((session) => session.id === contextMenu.sessionId)?.pinnedAt ? '取消置顶' : '置顶'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onArchiveSession(contextMenu.sessionId);
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-accent"
          >
            <Archive className="h-4 w-4" />
            <span>归档</span>
          </button>
        </div>
      ) : null}
    </aside>
  );
}

function SessionListSection({
  title,
  sessions,
  activeSessionId,
  customAgents,
  nowMs,
  dragState,
  emptyText,
  onOpenContextMenu,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onSelectSession,
}: {
  title: string;
  sessions: ChatSession[];
  activeSessionId: string;
  customAgents: CustomAgent[];
  nowMs: number;
  dragState: DragState | null;
  emptyText?: string;
  onOpenContextMenu: (event: MouseEvent, sessionId: string) => void;
  onPointerDown: (event: PointerEvent, sessionId: string) => void;
  onPointerMove: (event: PointerEvent, sessionId: string) => void;
  onPointerUp: (event: PointerEvent, sessionId: string) => void;
  onPointerCancel: (sessionId: string) => void;
  onSelectSession: (sessionId: string) => void;
}) {
  return (
    <div>
      <div className="mb-1 px-2 py-1">
        <span className="text-xs font-medium uppercase text-muted-foreground">{title}</span>
      </div>
      <div className="space-y-1">
        {sessions.length === 0 ? (
          emptyText ? <div className="px-3 py-2 text-sm text-muted-foreground">{emptyText}</div> : null
        ) : (
          sessions.map((session) => {
            const visibleAgents = filterVisibleConversationAgents(summarizeConversationAgents(session, customAgents));
            const groupChat = Boolean(session.isGroupMode || visibleAgents.length > 1);
            const agentNames = visibleAgents
              .map((agent) => agent.name)
              .join(', ');

            return (
              <div key={session.id} className="relative overflow-hidden rounded-lg">
                <div
                  className={`absolute inset-y-0 right-0 flex w-24 items-center justify-center bg-blue-500 text-xs font-medium text-white transition-opacity ${
                    dragState?.sessionId === session.id && dragState.dragging ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  松开归档
                </div>
                <div
                  onContextMenu={(event) => onOpenContextMenu(event, session.id)}
                  onPointerDown={(event) => onPointerDown(event, session.id)}
                  onPointerMove={(event) => onPointerMove(event, session.id)}
                  onPointerUp={(event) => onPointerUp(event, session.id)}
                  onPointerCancel={() => onPointerCancel(session.id)}
                  style={{
                    transform: dragState?.sessionId === session.id
                      ? `translateX(${dragState.offsetX}px)`
                      : undefined,
                  }}
                  className={`relative flex items-start gap-1 px-3 py-2.5 transition-colors ${
                    dragState?.sessionId === session.id ? 'touch-pan-y bg-card' : ''
                  } ${
                    session.id === activeSessionId ? 'bg-accent' : 'bg-card hover:bg-accent'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSession(session.id)}
                    className="block min-w-0 flex-1 text-left"
                  >
                    <div className="mb-1 flex min-w-0 items-start justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{session.title}</span>
                      {session.unreadCount ? (
                        <span
                          className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-blue-500 px-1 text-[10px] font-semibold leading-none text-white"
                          aria-label={`${session.unreadCount} 条未读消息`}
                          title={`${session.unreadCount} 条未读消息`}
                        >
                          {session.unreadCount > 99 ? '99+' : session.unreadCount}
                        </span>
                      ) : null}
                      {session.pinnedAt ? (
                        <Pin className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <div className="flex min-w-0 flex-1 items-center gap-1">
                        {groupChat ? (
                          <UsersRound className="h-3 w-3 shrink-0" />
                        ) : (
                          <BotMessageSquare className="h-3 w-3 shrink-0" />
                        )}
                        <span className="block min-w-0 truncate">{agentNames || '未选择 Agent'}</span>
                      </div>
                      <span className="shrink-0">{formatRelativeTime(session.updatedAt, nowMs)}</span>
                    </div>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
