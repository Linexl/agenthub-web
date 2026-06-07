import { useEffect, useMemo, useRef, useState } from 'react';
import { LeftSidebar } from './components/LeftSidebar';
import { ChatArea } from './components/ChatArea';
import { RightPanel } from './components/RightPanel';
import { SettingsPage } from './components/SettingsPage';
import { AgentsPage } from './components/AgentsPage';
import {
  applyPermissionEvent,
  createId,
  createRun,
  createSessionFromEvent,
  deriveTitle,
  ensureAgent,
  eventText,
  isTextEvent,
  isThoughtEvent,
  runStatusFromEvent,
} from './agenthub';
import {
  loadCustomAgents,
  loadSessions,
  loadSettings,
  saveCustomAgents,
  saveSessions,
  saveSettings,
} from './storage';
import type {
  AgentRunView,
  ChatSession,
  ConnectionStatus,
  CustomAgent,
  PermissionDecision,
  ProxyEvent,
  AgentSelection,
  SettingsState,
} from './types';

const DRAFT_SESSION_ID = 'draft_new_session';

export default function App() {
  const [settings, setSettings] = useState<SettingsState>(() => loadSettings());
  const [customAgents, setCustomAgents] = useState<CustomAgent[]>(() => loadCustomAgents());
  const [sessions, setSessions] = useState<ChatSession[]>(() => loadSessions());
  const [activeSessionId, setActiveSessionId] = useState(() => loadSessions()[0]?.id || '');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [connectionError, setConnectionError] = useState('');
  const [mainView, setMainView] = useState<'chat' | 'agents' | 'settings'>('chat');
  const [agentSelection, setAgentSelection] = useState<AgentSelection>(() => (
    customAgents[0] ? { type: 'custom', id: customAgents[0].id } : { type: 'base', id: 'codex' }
  ));
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const socketRef = useRef<WebSocket | null>(null);
  const pendingFirstPromptRef = useRef<{
    prompt: string;
    agents: string[];
    turnId: string;
    createdAt: string;
  } | null>(null);

  const activeSession = useMemo(
    () => {
      if (activeSessionId === DRAFT_SESSION_ID || (!activeSessionId && sessions.length === 0)) {
        const timestamp = new Date().toISOString();
        return {
          id: DRAFT_SESSION_ID,
          title: '新会话',
          workspaceName: '',
          workspacePath: '',
          agents: settings.selectedAgents.map((agent) => ({ agent, status: 'unknown' as const })),
          createdAt: timestamp,
          updatedAt: timestamp,
          turns: [],
          files: [],
        };
      }

      return sessions.find((session) => session.id === activeSessionId) || sessions[0];
    },
    [activeSessionId, sessions, settings.selectedAgents],
  );

  useEffect(() => {
    saveSessions(sessions.filter((session) => !session.id.startsWith('pending_')));
  }, [sessions]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveCustomAgents(customAgents);
  }, [customAgents]);

  useEffect(() => {
    if (connectionStatus === 'connected' && activeSession?.id && activeSession.id !== DRAFT_SESSION_ID) {
      requestWorkspaceFiles(activeSession.id);
    }
  }, [connectionStatus, activeSession?.id]);

  useEffect(() => {
    setConnectionStatus('connecting');
    setConnectionError('');

    const socket = new WebSocket(settings.wsUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      setConnectionStatus('connected');
      setConnectionError('');
    };

    socket.onclose = () => {
      setConnectionStatus('disconnected');
    };

    socket.onerror = () => {
      setConnectionStatus('error');
      setConnectionError(`无法连接到 ${settings.wsUrl}`);
    };

    socket.onmessage = (event) => {
      let payload: ProxyEvent;
      try {
        payload = JSON.parse(event.data);
      } catch {
        payload = { type: 'raw', text: String(event.data) };
      }

      handleProxyEvent(payload);
    };

    return () => {
      socket.close();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, [settings.wsUrl]);

  function updateSettings(patch: Partial<SettingsState>) {
    setSettings((current) => ({ ...current, ...patch }));
  }

  function sendSocket(data: unknown) {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(data));
    return true;
  }

  function newSession() {
    pendingFirstPromptRef.current = null;
    setActiveSessionId(DRAFT_SESSION_ID);
    setMainView('chat');
  }

  function openSessions() {
    setMainView('chat');
  }

  function selectSession(sessionId: string) {
    setActiveSessionId(sessionId);
    setMainView('chat');
    requestWorkspaceFiles(sessionId);
  }

  function deleteSession(sessionId: string) {
    setSessions((current) => {
      const next = current.filter((session) => session.id !== sessionId);
      if (sessionId === activeSessionId) {
        setActiveSessionId(next[0]?.id || '');
      }
      return next;
    });
  }

  function selectAgent(selection: AgentSelection) {
    setAgentSelection(selection);
    setMainView('agents');
  }

  function sendPrompt(prompt: string) {
    const trimmed = prompt.trim();
    if (!trimmed || !activeSession || activeSession.id.startsWith('pending_')) return;

    const agents = resolveRuntimeAgents(settings.selectedAgents, customAgents);
    const turnId = createId('turn');
    const updatedAt = new Date().toISOString();

    if (activeSession.id === DRAFT_SESSION_ID) {
      pendingFirstPromptRef.current = {
        prompt: trimmed,
        agents,
        turnId,
        createdAt: updatedAt,
      };

      if (!sendSocket({ type: 'conversation.create', agents })) {
        pendingFirstPromptRef.current = null;
        setConnectionError(`无法创建会话：${settings.wsUrl} 未连接。`);
      }
      return;
    }

    setSessions((current) => current.map((session) =>
      session.id === activeSession.id
        ? appendUserTurn(session, trimmed, agents, turnId, updatedAt)
        : session,
    ));

    const sent = sendSocket({
      type: 'prompt',
      conversationId: activeSession.id,
      turnId,
      agents,
      prompt: trimmed,
      mode: 'parallel',
      approveAll: settings.toolApprovalMode === 'allow-all',
      denyAll: settings.toolApprovalMode === 'deny-all',
    });

    if (!sent) {
      appendConversationError(activeSession.id, turnId, `WebSocket 未连接：${settings.wsUrl}`);
    }
  }

  function cancelTask() {
    if (!activeSession) return;
    sendSocket({ type: 'cancel', conversationId: activeSession.id });
  }

  function respondToPermission(params: {
    conversationId: string;
    turnId: string;
    runId: string;
    requestId: string;
    decision: PermissionDecision;
  }) {
    const sent = sendSocket({
      type: 'permission.response',
      conversationId: params.conversationId,
      turnId: params.turnId,
      runId: params.runId,
      requestId: params.requestId,
      decision: params.decision,
    });

    if (!sent) {
      appendConversationError(params.conversationId, params.turnId, `WebSocket 未连接：${settings.wsUrl}`);
    }
  }

  function appendConversationError(conversationId: string, turnId: string, message: string) {
    handleProxyEvent({
      type: 'error',
      conversationId,
      turnId,
      runId: createId('run'),
      agent: 'system',
      message,
    });
  }

  function requestWorkspaceFiles(conversationId?: string) {
    if (!conversationId || conversationId === DRAFT_SESSION_ID || conversationId.startsWith('pending_')) return;
    sendSocket({ type: 'workspace.files', conversationId });
  }

  function handleProxyEvent(event: ProxyEvent) {
    if (event.type === 'conversation.created') {
      const createdSession = createSessionFromEvent(event);
      const pendingFirstPrompt = pendingFirstPromptRef.current;
      pendingFirstPromptRef.current = null;
      const session = pendingFirstPrompt
        ? appendUserTurn(
            createdSession,
            pendingFirstPrompt.prompt,
            pendingFirstPrompt.agents,
            pendingFirstPrompt.turnId,
            pendingFirstPrompt.createdAt,
          )
        : createdSession;

      setSessions((current) => dedupeSessions([session, ...current.filter((item) => item.id !== session.id)]));
      setActiveSessionId(session.id);
      requestWorkspaceFiles(session.id);

      if (pendingFirstPrompt) {
        const sent = sendSocket({
          type: 'prompt',
          conversationId: session.id,
          turnId: pendingFirstPrompt.turnId,
          agents: pendingFirstPrompt.agents,
          prompt: pendingFirstPrompt.prompt,
          mode: 'parallel',
          approveAll: settings.toolApprovalMode === 'allow-all',
          denyAll: settings.toolApprovalMode === 'deny-all',
        });
        if (!sent) {
          appendConversationError(session.id, pendingFirstPrompt.turnId, `WebSocket 未连接：${settings.wsUrl}`);
        }
      }
      return;
    }

    if (!event.conversationId) {
      setConnectionError(eventText(event) || event.message || '代理返回了未归属到会话的事件。');
      return;
    }

    if (event.type === 'workspace.files') {
      const files = Array.isArray(event.files)
        ? event.files.flatMap((file) => {
            if (!file || typeof file !== 'object') return [];
            const record = file as Record<string, unknown>;
            if (typeof record.path !== 'string' || typeof record.name !== 'string') return [];
            return {
              path: record.path,
              name: record.name,
              size: typeof record.size === 'number' ? record.size : 0,
              updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : undefined,
            };
          })
        : [];

      setSessions((current) =>
        current.map((session) =>
          session.id === event.conversationId
            ? {
                ...session,
                files,
                filesUpdatedAt: typeof event.updatedAt === 'string' ? event.updatedAt : new Date().toISOString(),
                filesTruncated: Boolean(event.truncated),
              }
            : session,
        ),
      );
      return;
    }

    setSessions((current) =>
      current.map((session) => {
        if (session.id !== event.conversationId) return session;
        return applyEventToSession(session, event);
      }),
    );

    if (event.type === 'done' || event.type === 'cancelled') {
      requestWorkspaceFiles(event.conversationId);
    }
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      <LeftSidebar
        sessions={sessions}
        activeSessionId={activeSession?.id || ''}
        settings={settings}
        customAgents={customAgents}
        agentSelection={agentSelection}
        connectionStatus={connectionStatus}
        onNewSession={newSession}
        onOpenSessions={openSessions}
        onSelectSession={selectSession}
        onDeleteSession={deleteSession}
        onOpenSettings={() => setMainView('settings')}
        onOpenAgents={() => setMainView('agents')}
        onSelectAgent={selectAgent}
        settingsOpen={mainView === 'settings'}
        agentsOpen={mainView === 'agents'}
      />
      {mainView === 'settings' ? (
        <SettingsPage
          settings={settings}
          onSettingsChange={updateSettings}
        />
      ) : mainView === 'agents' ? (
        <AgentsPage
          settings={settings}
          customAgents={customAgents}
          selection={agentSelection}
          onCustomAgentsChange={setCustomAgents}
          onSelectionChange={setAgentSelection}
          onSettingsChange={updateSettings}
        />
      ) : (
        <ChatArea
          session={activeSession}
          settings={settings}
          connectionStatus={connectionStatus}
          connectionError={connectionError}
          onSendPrompt={sendPrompt}
          onCancelTask={cancelTask}
          onPermissionResponse={respondToPermission}
          onSettingsChange={updateSettings}
          onCreateSession={newSession}
          debugMode={settings.debugMode}
          rightPanelOpen={rightPanelOpen}
          onToggleRightPanel={() => setRightPanelOpen((open) => !open)}
        />
      )}
      {mainView === 'chat' && rightPanelOpen ? (
        <RightPanel session={activeSession} debugMode={settings.debugMode} />
      ) : null}
    </div>
  );
}

function applyEventToSession(session: ChatSession, event: ProxyEvent): ChatSession {
  const turnId = event.turnId || createId('turn');
  const runId = event.runId || createId('run');
  const agent = event.agent || 'agent';
  const now = new Date().toISOString();
  const agents = ensureAgent(session.agents, agent);
  const existingTurn = session.turns.find((turn) => turn.id === turnId);

  const turns = existingTurn
    ? session.turns.map((turn) =>
        turn.id === turnId
          ? {
              ...turn,
              runs: applyEventToRuns(turn.runs, event, runId, agent),
            }
          : turn,
      )
    : [
        ...session.turns,
        {
          id: turnId,
          userMessage: event.type === 'error' ? '系统事件' : '',
          runs: applyEventToRuns([], event, runId, agent),
          createdAt: now,
        },
      ];

  return {
    ...session,
    agents: agents.map((item) =>
      item.agent === agent
        ? {
            ...item,
            status: event.type === 'run.started' ? 'running' : event.type === 'error' ? 'error' : item.status,
          }
        : item,
    ),
    workspacePath: event.workspacePath || session.workspacePath,
    turns,
    updatedAt: now,
  };
}

function appendUserTurn(
  session: ChatSession,
  userMessage: string,
  agents: string[],
  turnId: string,
  createdAt: string,
): ChatSession {
  return {
    ...session,
    title: session.turns.length === 0 ? deriveTitle(userMessage) : session.title,
    agents: agents.reduce((items, agent) => ensureAgent(items, agent), session.agents),
    updatedAt: createdAt,
    turns: [
      ...session.turns,
      {
        id: turnId,
        userMessage,
        runs: [],
        createdAt,
      },
    ],
  };
}

function applyEventToRuns(
  runs: AgentRunView[],
  event: ProxyEvent,
  runId: string,
  agent: string,
): AgentRunView[] {
  const existing = runs.find((run) => run.runId === runId);
  const base = existing || createRun(runId, agent);
  const text = eventText(event);
  const appendThought = isThoughtEvent(event) && text;
  const appendContent = isTextEvent(event) && !isThoughtEvent(event) && text;

  const updated: AgentRunView = {
    ...base,
    agent,
    content: appendContent ? `${base.content}${text}` : base.content,
    thoughtContent: appendThought ? `${base.thoughtContent}${text}` : base.thoughtContent,
    events: [...base.events, event],
    permissions: applyPermissionEvent(base.permissions, event),
    status: event.type === 'run.started' ? 'running' : runStatusFromEvent(event, base.status),
    updatedAt: new Date().toISOString(),
  };

  if (!existing) return [...runs, updated];
  return runs.map((run) => (run.runId === runId ? updated : run));
}

function dedupeSessions(sessions: ChatSession[]) {
  const seen = new Set<string>();
  return sessions.filter((session) => {
    if (seen.has(session.id)) return false;
    seen.add(session.id);
    return true;
  });
}

function resolveRuntimeAgents(selectedAgents: string[], customAgents: CustomAgent[]) {
  const selected = selectedAgents.length > 0 ? [selectedAgents[0]] : ['codex'];
  const customAgentById = new Map(customAgents.map((agent) => [agent.id, agent]));
  const runtimeAgents = selected.map((agentId) => customAgentById.get(agentId)?.baseAgentId || agentId);
  return [runtimeAgents[0] || 'codex'];
}
