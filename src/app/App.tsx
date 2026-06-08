import { useEffect, useMemo, useRef, useState } from 'react';
import { LeftSidebar } from './components/LeftSidebar';
import { ChatArea } from './components/ChatArea';
import { RightPanel } from './components/RightPanel';
import { SettingsPage } from './components/SettingsPage';
import { AgentsPage } from './components/AgentsPage';
import {
  applyPermissionEvent,
  createId,
  createPromptPlan,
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
  ArtifactContent,
  BackendPromptDebug,
  ChatAttachment,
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
  const activeSessionIdRef = useRef(activeSessionId);
  const mainViewRef = useRef(mainView);
  const artifactRequestsRef = useRef(new Map<string, {
    resolve: (content: ArtifactContent) => void;
    reject: (error: Error) => void;
    timer: number;
  }>());
  const conversationCreateRequestsRef = useRef(new Map<string, {
    resolve: (session: ChatSession) => void;
    reject: (error: Error) => void;
    timer: number;
  }>());
  const pendingFirstPromptRef = useRef<{
    userMessage: string;
    attachments: ChatAttachment[];
    selectedAgents: string[];
    includePromptEnhancements: boolean;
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

      const activeSessions = orderSessions(sessions).filter((session) => !session.archivedAt);
      return sessions.find((session) => session.id === activeSessionId && !session.archivedAt) || activeSessions[0];
    },
    [activeSessionId, sessions, settings.selectedAgents],
  );
  const promptEnhancementsEnabled = settings.debugMode ? settings.promptEnhancementsEnabled : true;
  const orderedSessions = useMemo(() => orderSessions(sessions), [sessions]);
  const activeSessions = useMemo(() => orderedSessions.filter((session) => !session.archivedAt), [orderedSessions]);
  const archivedSessions = useMemo(() => orderArchivedSessions(sessions), [sessions]);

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
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    mainViewRef.current = mainView;
  }, [mainView]);

  useEffect(() => {
    if (mainView === 'chat' && activeSessionId && activeSessionId !== DRAFT_SESSION_ID && document.hasFocus()) {
      markSessionRead(activeSessionId);
    }
  }, [activeSessionId, mainView]);

  useEffect(() => {
    const markActiveSessionRead = () => {
      if (
        mainViewRef.current === 'chat' &&
        activeSessionIdRef.current &&
        activeSessionIdRef.current !== DRAFT_SESSION_ID
      ) {
        markSessionRead(activeSessionIdRef.current);
      }
    };

    window.addEventListener('focus', markActiveSessionRead);
    return () => window.removeEventListener('focus', markActiveSessionRead);
  }, []);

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
      for (const [requestId, request] of artifactRequestsRef.current) {
        window.clearTimeout(request.timer);
        request.reject(new Error('WebSocket 已断开'));
        artifactRequestsRef.current.delete(requestId);
      }
      for (const [requestId, request] of conversationCreateRequestsRef.current) {
        window.clearTimeout(request.timer);
        request.reject(new Error('WebSocket 已断开'));
        conversationCreateRequestsRef.current.delete(requestId);
      }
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

  function httpBaseUrl() {
    try {
      const url = new URL(settings.wsUrl);
      url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
      url.port = '3001';
      url.pathname = '';
      url.search = '';
      url.hash = '';
      return url.toString().replace(/\/$/, '');
    } catch {
      return 'http://127.0.0.1:3001';
    }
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
    markSessionRead(sessionId);
    requestWorkspaceFiles(sessionId);
  }

  function markSessionRead(sessionId: string) {
    setSessions((current) =>
      current.map((session) =>
        session.id === sessionId && session.unreadCount
          ? { ...session, unreadCount: 0 }
          : session,
      ),
    );
  }

  function deleteSession(sessionId: string) {
    setSessions((current) => {
      const next = current.filter((session) => session.id !== sessionId);
      if (sessionId === activeSessionId) {
        setActiveSessionId(orderSessions(next).find((session) => !session.archivedAt)?.id || '');
      }
      return next;
    });
  }

  function archiveSession(sessionId: string) {
    const now = new Date().toISOString();
    setSessions((current) => {
      const next = current.map((session) =>
        session.id === sessionId
          ? { ...session, archivedAt: now, pinnedAt: undefined }
          : session,
      );
      if (sessionId === activeSessionId) {
        setActiveSessionId(orderSessions(next).find((session) => !session.archivedAt)?.id || '');
      }
      return next;
    });
  }

  function restoreSession(sessionId: string) {
    const now = new Date().toISOString();
    setSessions((current) =>
      current.map((session) =>
        session.id === sessionId
          ? { ...session, archivedAt: undefined, updatedAt: now }
          : session,
      ),
    );
    setActiveSessionId(sessionId);
    setMainView('chat');
  }

  function toggleSessionPinned(sessionId: string) {
    const now = new Date().toISOString();
    setSessions((current) =>
      current.map((session) =>
        session.id === sessionId
          ? { ...session, pinnedAt: session.pinnedAt ? undefined : now }
          : session,
      ),
    );
  }

  function renameSession(sessionId: string, title: string) {
    const normalizedTitle = title.trim().replace(/\s+/g, ' ');
    if (!normalizedTitle || sessionId === DRAFT_SESSION_ID || sessionId.startsWith('pending_')) return;

    setSessions((current) =>
      current.map((session) =>
        session.id === sessionId
          ? { ...session, title: normalizedTitle }
          : session,
      ),
    );
  }

  function selectAgent(selection: AgentSelection) {
    setAgentSelection(selection);
    setMainView('agents');
  }

  async function ensureUploadSession(): Promise<ChatSession> {
    if (!activeSession) throw new Error('请先创建会话。');
    if (activeSession.id !== DRAFT_SESSION_ID && !activeSession.id.startsWith('pending_')) return activeSession;

    const requestId = createId('convreq');
    const sent = sendSocket({ type: 'conversation.create', agents: settings.selectedAgents, requestId });
    if (!sent) throw new Error(`无法创建会话：${settings.wsUrl} 未连接。`);

    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        conversationCreateRequestsRef.current.delete(requestId);
        reject(new Error('创建会话超时'));
      }, 15000);
      conversationCreateRequestsRef.current.set(requestId, { resolve, reject, timer });
    });
  }

  function uploadAttachment(
    conversationId: string,
    turnId: string,
    file: File,
    onProgress: (progress: number) => void,
  ): Promise<ChatAttachment> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const uploadUrl = `${httpBaseUrl()}/api/conversations/${encodeURIComponent(conversationId)}/attachments?turnId=${encodeURIComponent(turnId)}`;
      xhr.open('POST', uploadUrl);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.setRequestHeader('X-AgentHub-File-Name', encodeURIComponent(file.name));
      xhr.setRequestHeader('X-AgentHub-File-Type', file.type || 'application/octet-stream');
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error(readUploadError(xhr.responseText) || `上传失败：HTTP ${xhr.status}`));
          return;
        }
        try {
          const attachment = JSON.parse(xhr.responseText) as ChatAttachment;
          resolve({
            ...attachment,
            url: attachment.url ? `${httpBaseUrl()}${attachment.url}` : undefined,
          });
        } catch {
          reject(new Error('上传响应格式错误'));
        }
      };
      xhr.onerror = () => reject(new Error('附件上传网络错误'));
      xhr.send(file);
    });
  }

  async function deleteAttachment(conversationId: string, attachment: ChatAttachment) {
    if (!attachment.path) return;
    const attachmentPath = attachment.path.split('/').map(encodeURIComponent).join('/');
    const url = `${httpBaseUrl()}/api/conversations/${encodeURIComponent(conversationId)}/attachments/${attachmentPath}`;
    await fetch(url, { method: 'DELETE' }).catch(() => undefined);
  }

  function sendPrompt(prompt: string, attachments: ChatAttachment[] = []) {
    const trimmed = prompt.trim();
    if ((!trimmed && attachments.length === 0) || !activeSession || activeSession.id.startsWith('pending_')) return;

    const turnId = createId('turn');
    const updatedAt = new Date().toISOString();
    const promptPlan = createPromptPlan({
      selectedAgents: settings.selectedAgents,
      customAgents,
      conversationId: activeSession.id,
      turnId,
      workspacePath: activeSession.workspacePath,
      userMessage: trimmed,
      includePromptEnhancements: promptEnhancementsEnabled,
      includePlatformPrompt: activeSession.id === DRAFT_SESSION_ID || activeSession.turns.length === 0,
      currentTime: updatedAt,
    });

    if (activeSession.id === DRAFT_SESSION_ID) {
      pendingFirstPromptRef.current = {
        userMessage: trimmed,
        attachments,
        selectedAgents: settings.selectedAgents,
        includePromptEnhancements: promptEnhancementsEnabled,
        turnId,
        createdAt: updatedAt,
      };

      if (!sendSocket({ type: 'conversation.create', agents: promptPlan.agents })) {
        pendingFirstPromptRef.current = null;
        setConnectionError(`无法创建会话：${settings.wsUrl} 未连接。`);
      }
      return;
    }

    setSessions((current) => current.map((session) =>
      session.id === activeSession.id
        ? appendUserTurn(session, trimmed, promptPlan.agents, turnId, updatedAt, {
            agents: promptPlan.agents,
            prompt: promptPlan.prompt,
            userPrompt: trimmed,
            attachments,
            agentSnapshots: promptPlan.agentSnapshots,
          }, attachments)
        : session,
    ));

    const sent = sendSocket({
      type: 'prompt',
      conversationId: activeSession.id,
      turnId,
      agents: promptPlan.agents,
      prompt: promptPlan.prompt,
      userPrompt: trimmed,
      attachments,
      agentSnapshots: promptPlan.agentSnapshots,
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

  function readArtifact(conversationId: string, path: string): Promise<ArtifactContent> {
    const requestId = createId('artifact');
    const sent = sendSocket({ type: 'artifact.read', conversationId, path, requestId });
    if (!sent) return Promise.reject(new Error(`WebSocket 未连接：${settings.wsUrl}`));

    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        artifactRequestsRef.current.delete(requestId);
        reject(new Error('读取产物超时'));
      }, 15000);
      artifactRequestsRef.current.set(requestId, { resolve, reject, timer });
    });
  }

  function handleProxyEvent(event: ProxyEvent) {
    if (event.type === 'conversation.created') {
      const createdSession = createSessionFromEvent(event);
      const requestId = typeof event.requestId === 'string' ? event.requestId : '';
      const createRequest = conversationCreateRequestsRef.current.get(requestId);
      if (createRequest) {
        window.clearTimeout(createRequest.timer);
        conversationCreateRequestsRef.current.delete(requestId);
      }
      const pendingFirstPrompt = pendingFirstPromptRef.current;
      if (!createRequest) pendingFirstPromptRef.current = null;
      const pendingPromptPlan = pendingFirstPrompt
        ? createPromptPlan({
            selectedAgents: pendingFirstPrompt.selectedAgents,
            customAgents,
            conversationId: createdSession.id,
            turnId: pendingFirstPrompt.turnId,
            workspacePath: createdSession.workspacePath,
            userMessage: pendingFirstPrompt.userMessage,
            includePromptEnhancements: pendingFirstPrompt.includePromptEnhancements,
            includePlatformPrompt: true,
            currentTime: pendingFirstPrompt.createdAt,
          })
        : undefined;
      const session = pendingFirstPrompt
        ? appendUserTurn(
            createdSession,
            pendingFirstPrompt.userMessage,
            pendingPromptPlan?.agents || [],
            pendingFirstPrompt.turnId,
            pendingFirstPrompt.createdAt,
            pendingPromptPlan
              ? {
                  agents: pendingPromptPlan.agents,
                  prompt: pendingPromptPlan.prompt,
                  userPrompt: pendingFirstPrompt.userMessage,
                  attachments: pendingFirstPrompt.attachments,
                  agentSnapshots: pendingPromptPlan.agentSnapshots,
                }
              : undefined,
            pendingFirstPrompt.attachments,
          )
        : createdSession;

      setSessions((current) => dedupeSessions([session, ...current.filter((item) => item.id !== session.id)]));
      setActiveSessionId(session.id);
      requestWorkspaceFiles(session.id);

      if (createRequest) {
        createRequest.resolve(session);
        return;
      }

      if (pendingFirstPrompt) {
        const sent = sendSocket({
          type: 'prompt',
          conversationId: session.id,
          turnId: pendingFirstPrompt.turnId,
          agents: pendingPromptPlan?.agents || [],
          prompt: pendingPromptPlan?.prompt || pendingFirstPrompt.userMessage,
          userPrompt: pendingFirstPrompt.userMessage,
          attachments: pendingFirstPrompt.attachments,
          agentSnapshots: pendingPromptPlan?.agentSnapshots || [],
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

    if (event.type === 'artifact.content' || event.type === 'artifact.error') {
      const requestId = typeof event.requestId === 'string' ? event.requestId : '';
      const pendingRequest = artifactRequestsRef.current.get(requestId);
      if (!pendingRequest) return;
      window.clearTimeout(pendingRequest.timer);
      artifactRequestsRef.current.delete(requestId);

      if (event.type === 'artifact.content' && isArtifactContent(event.artifact)) {
        pendingRequest.resolve(event.artifact);
      } else {
        pendingRequest.reject(new Error(typeof event.message === 'string' ? event.message : '读取产物失败'));
      }
      return;
    }

    setSessions((current) =>
      current.map((session) => {
        if (session.id !== event.conversationId) return session;
        const updatedSession = applyEventToSession(session, event);
        if (event.type !== 'done') return updatedSession;
        const userIsReadingSession =
          mainViewRef.current === 'chat' &&
          activeSessionIdRef.current === event.conversationId &&
          document.hasFocus();
        if (userIsReadingSession) return { ...updatedSession, unreadCount: 0 };
        return {
          ...updatedSession,
          unreadCount: (updatedSession.unreadCount || 0) + 1,
        };
      }),
    );

    if (event.type === 'done' || event.type === 'cancelled') {
      requestWorkspaceFiles(event.conversationId);
    }
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      <LeftSidebar
        sessions={activeSessions}
        activeSessionId={activeSession?.id || ''}
        settings={settings}
        customAgents={customAgents}
        agentSelection={agentSelection}
        connectionStatus={connectionStatus}
        onNewSession={newSession}
        onOpenSessions={openSessions}
        onSelectSession={selectSession}
        onArchiveSession={archiveSession}
        onToggleSessionPinned={toggleSessionPinned}
        onOpenSettings={() => setMainView('settings')}
        onOpenAgents={() => setMainView('agents')}
        onSelectAgent={selectAgent}
        settingsOpen={mainView === 'settings'}
        agentsOpen={mainView === 'agents'}
      />
      {mainView === 'settings' ? (
        <SettingsPage
          settings={settings}
          archivedSessions={archivedSessions}
          onSettingsChange={updateSettings}
          onRestoreSession={restoreSession}
          onDeleteSession={deleteSession}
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
          customAgents={customAgents}
          connectionStatus={connectionStatus}
          connectionError={connectionError}
          onSendPrompt={sendPrompt}
          onEnsureUploadSession={ensureUploadSession}
          onUploadAttachment={uploadAttachment}
          onDeleteAttachment={deleteAttachment}
          onCancelTask={cancelTask}
          onPermissionResponse={respondToPermission}
          onSettingsChange={updateSettings}
          onCreateSession={newSession}
          onReadArtifact={readArtifact}
          debugMode={settings.debugMode}
          rightPanelOpen={rightPanelOpen}
          onToggleRightPanel={() => setRightPanelOpen((open) => !open)}
          onSelectAgent={selectAgent}
          onRenameSession={renameSession}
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

function isArtifactContent(value: unknown): value is ArtifactContent {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.path === 'string' &&
    typeof record.name === 'string' &&
    typeof record.size === 'number' &&
    typeof record.mimeType === 'string' &&
    typeof record.content === 'string'
  );
}

function readUploadError(text: string) {
  try {
    const parsed = JSON.parse(text) as { error?: unknown; message?: unknown };
    return typeof parsed.error === 'string'
      ? parsed.error
      : typeof parsed.message === 'string'
        ? parsed.message
        : '';
  } catch {
    return text;
  }
}

function appendUserTurn(
  session: ChatSession,
  userMessage: string,
  agents: string[],
  turnId: string,
  createdAt: string,
  backendPrompt?: BackendPromptDebug,
  attachments: ChatAttachment[] = [],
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
        attachments,
        backendPrompt,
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

function orderSessions(sessions: ChatSession[]) {
  return [...sessions].sort((left, right) => {
    if (left.pinnedAt && right.pinnedAt) {
      return new Date(right.pinnedAt).getTime() - new Date(left.pinnedAt).getTime();
    }
    if (left.pinnedAt) return -1;
    if (right.pinnedAt) return 1;
    return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
  });
}

function orderArchivedSessions(sessions: ChatSession[]) {
  return sessions
    .filter((session) => session.archivedAt)
    .sort((left, right) => {
      const leftTime = new Date(left.archivedAt || left.updatedAt).getTime();
      const rightTime = new Date(right.archivedAt || right.updatedAt).getTime();
      return rightTime - leftTime;
    });
}
