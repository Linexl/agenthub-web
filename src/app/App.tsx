import { useEffect, useMemo, useRef, useState } from 'react';
import { LeftSidebar } from './components/LeftSidebar';
import { ChatArea } from './components/ChatArea';
import { RightPanel } from './components/RightPanel';
import { SettingsPage } from './components/SettingsPage';
import { AgentsPage } from './components/AgentsPage';
import { apiBaseUrl, apiUrl, openTurnEventSource, requestJson } from './api';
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
  const eventSourcesRef = useRef(new Map<string, EventSource>());
  const activeSessionIdRef = useRef(activeSessionId);
  const mainViewRef = useRef(mainView);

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

    let cancelled = false;
    fetch(apiUrl(settings, '/health'))
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then(() => {
        if (cancelled) return;
        setConnectionStatus('connected');
        setConnectionError('');
      })
      .catch((error: Error) => {
        if (cancelled) return;
        setConnectionStatus('error');
        setConnectionError(`无法连接到 ${apiBaseUrl(settings)}：${error.message}`);
      });

    return () => {
      cancelled = true;
      closeAllEventSources();
    };
  }, [settings.apiBaseUrl]);

  function updateSettings(patch: Partial<SettingsState>) {
    setSettings((current) => ({ ...current, ...patch }));
  }

  function closeAllEventSources() {
    for (const source of eventSourcesRef.current.values()) source.close();
    eventSourcesRef.current.clear();
  }

  function newSession() {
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
    const event = await requestJson<ProxyEvent>(settings, '/api/conversations', {
      method: 'POST',
      body: JSON.stringify({ agents: settings.selectedAgents, requestId }),
    });
    const session = createSessionFromEvent(event);
    setSessions((current) => dedupeSessions([session, ...current.filter((item) => item.id !== session.id)]));
    setActiveSessionId(session.id);
    requestWorkspaceFiles(session.id);
    return session;
  }

  function uploadAttachment(
    conversationId: string,
    turnId: string,
    file: File,
    onProgress: (progress: number) => void,
  ): Promise<ChatAttachment> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const uploadUrl = apiUrl(settings, `/api/conversations/${encodeURIComponent(conversationId)}/attachments?turnId=${encodeURIComponent(turnId)}`);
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
            url: attachment.url ? `${apiBaseUrl(settings)}${attachment.url}` : undefined,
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
    const url = apiUrl(settings, `/api/conversations/${encodeURIComponent(conversationId)}/attachments/${attachmentPath}`);
    await fetch(url, { method: 'DELETE' }).catch(() => undefined);
  }

  async function sendPrompt(prompt: string, attachments: ChatAttachment[] = [], requestedTurnId?: string) {
    const trimmed = prompt.trim();
    if ((!trimmed && attachments.length === 0) || !activeSession || activeSession.id.startsWith('pending_')) return;

    const turnId = requestedTurnId || createId('turn');
    const updatedAt = new Date().toISOString();
    let targetSession = activeSession;

    if (targetSession.id === DRAFT_SESSION_ID) {
      try {
        const event = await requestJson<ProxyEvent>(settings, '/api/conversations', {
          method: 'POST',
          body: JSON.stringify({ agents: settings.selectedAgents }),
        });
        targetSession = createSessionFromEvent(event);
        setSessions((current) => dedupeSessions([targetSession, ...current.filter((item) => item.id !== targetSession.id)]));
        setActiveSessionId(targetSession.id);
      } catch (error) {
        setConnectionError(`无法创建会话：${error instanceof Error ? error.message : String(error)}`);
        return;
      }
    }

    const promptPlan = createPromptPlan({
      selectedAgents: settings.selectedAgents,
      customAgents,
      conversationId: targetSession.id,
      turnId,
      workspacePath: targetSession.workspacePath,
      userMessage: trimmed,
      includePromptEnhancements: promptEnhancementsEnabled,
      includePlatformPrompt: targetSession.turns.length === 0,
      currentTime: updatedAt,
    });

    setSessions((current) => current.map((item) =>
      item.id === targetSession.id
        ? appendUserTurn(item, trimmed, promptPlan.agents, turnId, updatedAt, {
            agents: promptPlan.agents,
            prompt: promptPlan.prompt,
            userPrompt: trimmed,
            attachments,
            agentSnapshots: promptPlan.agentSnapshots,
          }, attachments)
        : item,
    ));

    try {
      const response = await requestJson<{ streamUrl?: string }>(settings, `/api/conversations/${encodeURIComponent(targetSession.id)}/turns`, {
        method: 'POST',
        body: JSON.stringify({
          turnId,
          agents: promptPlan.agents,
          prompt: promptPlan.prompt,
          userPrompt: trimmed,
          attachments,
          agentSnapshots: promptPlan.agentSnapshots,
          mode: 'parallel',
          approveAll: settings.toolApprovalMode === 'allow-all',
          denyAll: settings.toolApprovalMode === 'deny-all',
        }),
      });
      openTurnStream(targetSession.id, turnId, response.streamUrl);
    } catch (error) {
      appendConversationError(targetSession.id, turnId, error instanceof Error ? error.message : String(error));
    }
  }

  async function cancelTask() {
    if (!activeSession) return;
    await requestJson(settings, `/api/conversations/${encodeURIComponent(activeSession.id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({}),
    }).catch((error: Error) => {
      appendConversationError(activeSession.id, createId('turn'), error.message);
    });
  }

  function respondToPermission(params: {
    conversationId: string;
    turnId: string;
    runId: string;
    requestId: string;
    decision: PermissionDecision;
  }) {
    requestJson(settings, `/api/conversations/${encodeURIComponent(params.conversationId)}/permissions/${encodeURIComponent(params.requestId)}`, {
      method: 'POST',
      body: JSON.stringify({
        turnId: params.turnId,
        runId: params.runId,
        decision: params.decision,
      }),
    }).catch((error: Error) => {
      appendConversationError(params.conversationId, params.turnId, error.message);
    });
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

  async function requestWorkspaceFiles(conversationId?: string) {
    if (!conversationId || conversationId === DRAFT_SESSION_ID || conversationId.startsWith('pending_')) return;
    try {
      handleProxyEvent(await requestJson<ProxyEvent>(settings, `/api/conversations/${encodeURIComponent(conversationId)}/workspace/files`));
    } catch (error) {
      setConnectionError(error instanceof Error ? error.message : String(error));
    }
  }

  function readArtifact(conversationId: string, path: string): Promise<ArtifactContent> {
    return requestJson<ProxyEvent>(
      settings,
      `/api/conversations/${encodeURIComponent(conversationId)}/artifacts?path=${encodeURIComponent(path)}`,
    ).then((event) => {
      if (event.type === 'artifact.content' && isArtifactContent(event.artifact)) return event.artifact;
      throw new Error(typeof event.message === 'string' ? event.message : '读取产物失败');
    });
  }

  function openTurnStream(conversationId: string, turnId: string, streamUrl?: string) {
    const key = `${conversationId}:${turnId}`;
    eventSourcesRef.current.get(key)?.close();
    const source = openTurnEventSource(settings, conversationId, turnId, streamUrl);
    eventSourcesRef.current.set(key, source);
    source.addEventListener('proxy', (event) => {
      try {
        handleProxyEvent(JSON.parse((event as MessageEvent).data) as ProxyEvent);
      } catch {
        handleProxyEvent({ type: 'raw', conversationId, turnId, text: (event as MessageEvent).data });
      }
    });
    source.addEventListener('done', () => {
      source.close();
      eventSourcesRef.current.delete(key);
      requestWorkspaceFiles(conversationId);
    });
    source.onerror = () => {
      setConnectionError(`SSE 事件流已断开：${apiBaseUrl(settings)}`);
      source.close();
      eventSourcesRef.current.delete(key);
    };
  }

  function handleProxyEvent(event: ProxyEvent) {
    if (event.type === 'conversation.created') {
      const createdSession = createSessionFromEvent(event);
      setSessions((current) => dedupeSessions([createdSession, ...current.filter((item) => item.id !== createdSession.id)]));
      setActiveSessionId(createdSession.id);
      requestWorkspaceFiles(createdSession.id);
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
