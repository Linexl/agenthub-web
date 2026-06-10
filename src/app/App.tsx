import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LeftSidebar } from './components/LeftSidebar';
import { ChatArea } from './components/ChatArea';
import { RightPanel } from './components/RightPanel';
import { SettingsPage } from './components/SettingsPage';
import { AgentsPage } from './components/AgentsPage';
import { apiBaseUrl, apiUrl, createWorkspaceVersion, openTurnEventSource, requestJson, requestWorkspaceDiff } from './api';
import {
  applyPermissionEvent,
  allMentionableAgents,
  buildGroupChatContext,
  createId,
  createOrchestratorPromptPlan,
  createPromptPlan,
  createRun,
  createSessionFromEvent,
  deriveTitle,
  ensureAgent,
  eventText,
  getDefaultAgentId,
  DEFAULT_AGENT_ID,
  isTextEvent,
  isThoughtEvent,
  ORCHESTRATOR_AGENT_ID,
  parseOrchestratorOutput,
  runStatusFromEvent,
  uniqueAgentIds,
} from './agenthub';
import {
  loadChatUiState,
  loadCustomAgents,
  loadSessions,
  loadSettings,
  saveChatUiState,
  saveCustomAgents,
  saveSessions,
  saveSettings,
  type ChatUiState,
} from './storage';
import type {
  AgentRunView,
  AgentPromptSnapshot,
  ArtifactAction,
  ArtifactContent,
  BackendPromptDebug,
  ChatAttachment,
  ChatSession,
  ConnectionStatus,
  ConversationAgent,
  CustomAgent,
  LocalTurn,
  MentionableAgent,
  OrchestratorDispatch,
  PermissionDecision,
  ProxyEvent,
  AgentSelection,
  RightPanelState,
  SettingsState,
  TurnDiffCard,
  WorkspaceDiffFile,
} from './types';
import type { ParsedArtifact } from './components/chat/Artifacts';

const DRAFT_SESSION_ID = 'draft_new_session';

export default function App() {
  const [settings, setSettings] = useState<SettingsState>(() => loadSettings());
  const [customAgents, setCustomAgents] = useState<CustomAgent[]>(() => loadCustomAgents());
  const initialSessionsRef = useRef<ChatSession[] | undefined>(undefined);
  const initialChatUiStateRef = useRef<ChatUiState | undefined>(undefined);
  if (!initialSessionsRef.current) initialSessionsRef.current = loadSessions();
  if (!initialChatUiStateRef.current) initialChatUiStateRef.current = loadChatUiState();

  const [sessions, setSessions] = useState<ChatSession[]>(() => initialSessionsRef.current || []);
  const [activeSessionId, setActiveSessionId] = useState(() => {
    const initialSessions = initialSessionsRef.current || [];
    const savedSessionId = initialChatUiStateRef.current?.activeSessionId || '';
    const savedSession = initialSessions.find((session) => session.id === savedSessionId && !session.archivedAt);
    return savedSession?.id || orderSessions(initialSessions).find((session) => !session.archivedAt)?.id || '';
  });
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [connectionError, setConnectionError] = useState('');
  const [mainView, setMainView] = useState<'chat' | 'agents' | 'settings'>('chat');
  const [agentSelection, setAgentSelection] = useState<AgentSelection>(() => (
    customAgents[0] ? { type: 'custom', id: customAgents[0].id } : { type: 'base', id: DEFAULT_AGENT_ID }
  ));
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [rightPanelState, setRightPanelState] = useState<RightPanelState>({ activeTab: 'preview' });
  const eventSourcesRef = useRef(new Map<string, EventSource>());
  const sessionsRef = useRef(sessions);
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
    sessionsRef.current = sessions;
  }, [sessions]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveChatUiState({
      activeSessionId: isPersistableSessionId(activeSessionId) ? activeSessionId : '',
    });
  }, [activeSessionId]);

  useEffect(() => {
    saveCustomAgents(customAgents);
  }, [customAgents]);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    if (!settings.debugMode && agentSelection.type === 'orchestrator') {
      setAgentSelection(customAgents[0] ? { type: 'custom', id: customAgents[0].id } : { type: 'base', id: DEFAULT_AGENT_ID });
    }
  }, [agentSelection.type, customAgents, settings.debugMode]);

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
    setRightPanelState({ activeTab: 'preview' });
  }, [activeSession?.id]);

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
    const normalizedPatch = patch.selectedAgents
      ? { ...patch, selectedAgents: [getDefaultAgentId(patch.selectedAgents)] }
      : patch;
    if (normalizedPatch.selectedAgents) {
      const nextDefaultAgentId = getDefaultAgentId(normalizedPatch.selectedAgents);
      setSessions((current) => current.map((session) =>
        shouldFollowGlobalDefaultAgent(session)
          ? applyDefaultAgentToEmptySession(session, nextDefaultAgentId)
          : session,
      ));
    }
    setSettings((current) => ({ ...current, ...normalizedPatch }));
  }

  function toggleMessageContextPin(params: { conversationId: string; turnId: string; runId?: string }) {
    const now = new Date().toISOString();
    updateSessions((current) => current.map((session) => {
      if (session.id !== params.conversationId) return session;
      return {
        ...session,
        turns: session.turns.map((turn) => {
          if (turn.id !== params.turnId) return turn;
          if (params.runId) {
            return {
              ...turn,
              runs: turn.runs.map((run) =>
                run.runId === params.runId
                  ? { ...run, pinnedContextAt: run.pinnedContextAt ? undefined : now }
                  : run,
              ),
            };
          }
          return {
            ...turn,
            pinnedContextAt: turn.pinnedContextAt ? undefined : now,
          };
        }),
      };
    }));
  }

  async function regenerateRun(params: { conversationId: string; turnId: string; runId: string }) {
    const session = sessionsRef.current.find((item) => item.id === params.conversationId);
    const turn = session?.turns.find((item) => item.id === params.turnId);
    const run = turn?.runs.find((item) => item.runId === params.runId);
    const snapshot = run ? findRunSnapshot(turn, run) : undefined;
    if (!session || !turn || !run || !snapshot?.finalPrompt.trim() || run.status === 'running') return;

    const turnId = createId('turn');
    const updatedAt = new Date().toISOString();
    const agentSnapshot = {
      ...snapshot,
      promptParts: {
        ...snapshot.promptParts,
      },
    };
    const agentPrompt = {
      agent: agentSnapshot.agentId,
      baseAgent: agentSnapshot.baseAgentId,
      prompt: agentSnapshot.finalPrompt,
    };
    const backendPrompt: BackendPromptDebug = {
      agents: [agentSnapshot.agentId],
      prompt: agentSnapshot.finalPrompt,
      userPrompt: agentSnapshot.promptParts.userMessage || agentSnapshot.finalPrompt,
      attachments: turn.backendPrompt?.attachments || turn.attachments || [],
      agentSnapshots: [agentSnapshot],
    };

    updateSessions((current) => current.map((item) => {
      if (item.id !== params.conversationId) return item;
      const withoutCurrentRun = removeRunFromSession(item, params.turnId, params.runId);
      return appendUserTurn(
        clearSessionDiffCards(withoutCurrentRun),
        '',
        [agentSnapshot.agentId],
        turnId,
        updatedAt,
        backendPrompt,
        [],
        {
          kind: 'dispatch',
          mentionedAgentIds: [agentSnapshot.agentId],
          targetAgentIds: [agentSnapshot.agentId],
          originTurnId: turn.originTurnId || turn.id,
          dispatchRound: turn.dispatchRound,
          introducedAgentIds: uniqueAgentIds([...(withoutCurrentRun.introducedAgentIds || []), agentSnapshot.agentId]),
          isGroupMode: withoutCurrentRun.isGroupMode,
        },
      );
    }));

    try {
      const response = await requestJson<{ streamUrl?: string }>(settings, `/api/conversations/${encodeURIComponent(params.conversationId)}/turns`, {
        method: 'POST',
        body: JSON.stringify({
          turnId,
          agents: [agentSnapshot.agentId],
          prompt: agentSnapshot.finalPrompt,
          userPrompt: backendPrompt.userPrompt,
          attachments: backendPrompt.attachments,
          agentSnapshots: [agentSnapshot],
          agentPrompts: [agentPrompt],
          mode: 'parallel',
          approveAll: settings.toolApprovalMode === 'allow-all',
          denyAll: settings.toolApprovalMode === 'deny-all',
        }),
      });
      openTurnStream(params.conversationId, turnId, response.streamUrl, { orchestrateAfterDone: Boolean(session.isGroupMode) });
    } catch (error) {
      appendConversationError(params.conversationId, turnId, error instanceof Error ? error.message : String(error));
    }
  }

  function closeAllEventSources() {
    for (const source of eventSourcesRef.current.values()) source.close();
    eventSourcesRef.current.clear();
  }

  function resetRightPanelForSession() {
    setRightPanelState({ activeTab: 'preview' });
  }

  function newSession() {
    resetRightPanelForSession();
    setActiveSessionId(DRAFT_SESSION_ID);
    setMainView('chat');
  }

  function openSessions() {
    setMainView('chat');
  }

  function selectSession(sessionId: string) {
    resetRightPanelForSession();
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
        resetRightPanelForSession();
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
        resetRightPanelForSession();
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
    resetRightPanelForSession();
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
    const defaultAgentId = getDefaultAgentId(settings.selectedAgents);
    const event = await requestJson<ProxyEvent>(settings, '/api/conversations', {
      method: 'POST',
      body: JSON.stringify({ agents: [defaultAgentId], requestId }),
    });
    const session = {
      ...createSessionFromEvent(event),
      defaultAgentId,
    };
    setSessions((current) => dedupeSessions([session, ...current.filter((item) => item.id !== session.id)]));
    resetRightPanelForSession();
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

  async function sendPrompt(
    prompt: string,
    attachments: ChatAttachment[] = [],
    requestedTurnId?: string,
    mentionedAgentIds: string[] = [],
  ) {
    const trimmed = prompt.trim();
    if ((!trimmed && attachments.length === 0) || !activeSession || activeSession.id.startsWith('pending_')) return;

    const turnId = requestedTurnId || createId('turn');
    const updatedAt = new Date().toISOString();
    let targetSession = activeSession;
    const explicitMentionedAgentIds = uniqueAgentIds(mentionedAgentIds);
    const defaultAgentId =
      targetSession.id === DRAFT_SESSION_ID && explicitMentionedAgentIds.length > 0
        ? explicitMentionedAgentIds[0]
        : resolveSessionDefaultAgentId(targetSession, settings.selectedAgents);
    const existingGroupMode = Boolean(
      targetSession.isGroupMode ||
      (targetSession.introducedAgentIds?.length || 0) > 1
    );
    const groupModeWithoutMention = Boolean(existingGroupMode && explicitMentionedAgentIds.length === 0);
    const targetAgentIds = groupModeWithoutMention
      ? []
      : explicitMentionedAgentIds.length > 0
        ? explicitMentionedAgentIds
        : [defaultAgentId];
    const routeInitialMultiMentionToOrchestrator = Boolean(
      targetSession.id === DRAFT_SESSION_ID && explicitMentionedAgentIds.length > 1,
    );

    if (targetSession.id === DRAFT_SESSION_ID) {
      try {
        const initialAgentIds =
          explicitMentionedAgentIds.length > 0
            ? targetAgentIds
            : uniqueAgentIds([defaultAgentId, ...targetAgentIds]);
        const event = await requestJson<ProxyEvent>(settings, '/api/conversations', {
          method: 'POST',
          body: JSON.stringify({ agents: initialAgentIds }),
        });
        targetSession = {
          ...createSessionFromEvent(event),
          defaultAgentId,
          introducedAgentIds: [defaultAgentId],
        };
        updateSessions((current) => dedupeSessions([targetSession, ...current.filter((item) => item.id !== targetSession.id)]));
        resetRightPanelForSession();
        setActiveSessionId(targetSession.id);
      } catch (error) {
        setConnectionError(`无法创建会话：${error instanceof Error ? error.message : String(error)}`);
        return;
      }
    }

    const nextIntroducedAgentIds = uniqueAgentIds([
      ...(targetSession.introducedAgentIds?.length ? targetSession.introducedAgentIds : [defaultAgentId]),
      ...targetAgentIds,
    ]);
    const isGroupMode = Boolean(targetSession.isGroupMode || nextIntroducedAgentIds.length > 1 || explicitMentionedAgentIds.length > 1);
    if (routeInitialMultiMentionToOrchestrator) {
      updateSessions((current) => current.map((item) =>
        item.id === targetSession.id
          ? appendUserTurn(clearSessionDiffCards(item), trimmed, [], turnId, updatedAt, {
              agents: [],
              prompt: trimmed,
              userPrompt: trimmed,
              attachments,
              agentSnapshots: [],
            }, attachments, {
              mentionedAgentIds: explicitMentionedAgentIds,
              targetAgentIds: [],
              defaultAgentId,
              introducedAgentIds: nextIntroducedAgentIds,
              isGroupMode,
              kind: 'user',
              originTurnId: turnId,
              dispatchRound: 0,
            })
          : item,
      ));
      void runOrchestrator(targetSession.id, turnId);
      return;
    }

    if (groupModeWithoutMention) {
      updateSessions((current) => current.map((item) =>
        item.id === targetSession.id
          ? appendUserTurn(clearSessionDiffCards(item), trimmed, [], turnId, updatedAt, {
              agents: [],
              prompt: trimmed,
              userPrompt: trimmed,
              attachments,
              agentSnapshots: [],
            }, attachments, {
              mentionedAgentIds: [],
              targetAgentIds: [],
              defaultAgentId,
              introducedAgentIds: nextIntroducedAgentIds,
              isGroupMode,
              kind: 'user',
              originTurnId: turnId,
              dispatchRound: 0,
            })
          : item,
      ));
      void runOrchestrator(targetSession.id, turnId);
      return;
    }

    const groupContextSession = {
      ...targetSession,
      introducedAgentIds: nextIntroducedAgentIds,
      isGroupMode,
    };
    const groupChatContext = isGroupMode
      ? buildGroupChatContext(groupContextSession, customAgents, nextIntroducedAgentIds)
      : undefined;
    const promptPlan = createPromptPlan({
      selectedAgents: targetAgentIds,
      customAgents,
      conversationId: targetSession.id,
      turnId,
      workspacePath: targetSession.workspacePath,
      userMessage: trimmed,
      groupChatContext,
      mentionedAgentIds: explicitMentionedAgentIds,
      targetAgentIds,
      includePromptEnhancements: promptEnhancementsEnabled,
      includePlatformPrompt: targetSession.turns.length === 0,
      currentTime: updatedAt,
    });

    updateSessions((current) => current.map((item) =>
      item.id === targetSession.id
        ? appendUserTurn(clearSessionDiffCards(item), trimmed, targetAgentIds, turnId, updatedAt, {
            agents: promptPlan.agents,
            prompt: promptPlan.prompt,
            userPrompt: trimmed,
            attachments,
            agentSnapshots: promptPlan.agentSnapshots,
          }, attachments, {
            mentionedAgentIds: explicitMentionedAgentIds,
            targetAgentIds,
            defaultAgentId,
            introducedAgentIds: nextIntroducedAgentIds,
            isGroupMode,
            kind: 'user',
            originTurnId: turnId,
            dispatchRound: 0,
          })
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
          agentPrompts: promptPlan.agentPrompts,
          mode: 'parallel',
          approveAll: settings.toolApprovalMode === 'allow-all',
          denyAll: settings.toolApprovalMode === 'deny-all',
        }),
      });
      openTurnStream(targetSession.id, turnId, response.streamUrl, { orchestrateAfterDone: isGroupMode });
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

  async function runOrchestrator(conversationId: string, completedTurnId: string) {
    const session = sessionsRef.current.find((item) => item.id === conversationId);
    if (!session?.isGroupMode) return;
    const completedTurn = session.turns.find((turn) => turn.id === completedTurnId);
    if (!completedTurn || completedTurn.kind === 'orchestrator') return;
    const originTurnId = completedTurn.originTurnId || completedTurn.id;
    const dispatchRound = (completedTurn.dispatchRound || 0) + 1;
    if (dispatchRound > settings.orchestrator.maxDispatchRounds) {
      appendSystemTurn(conversationId, `Orchestrator 调度已停止：超过最大调度轮数 ${settings.orchestrator.maxDispatchRounds}。`, originTurnId, dispatchRound);
      void loadTurnDiffCard(conversationId, originTurnId);
      return;
    }

    const introducedAgentIds = uniqueAgentIds(session.introducedAgentIds || []);
    const dispatchableAgents = introducedAgentIds
      .map((id) => resolveDispatchableAgent(id, customAgents))
      .filter((agent): agent is MentionableAgent => Boolean(agent));
    if (dispatchableAgents.length === 0) {
      void loadTurnDiffCard(conversationId, originTurnId);
      return;
    }

    const turnId = createId('turn');
    const updatedAt = new Date().toISOString();
    const groupChatContext = buildGroupChatContext(session, customAgents, introducedAgentIds);
    const promptPlan = createOrchestratorPromptPlan({
      orchestrator: settings.orchestrator,
      conversationId,
      turnId,
      workspacePath: session.workspacePath,
      groupChatContext,
      dispatchableAgents,
      currentTime: updatedAt,
    });

    setSessions((current) => current.map((item) =>
      item.id === conversationId
        ? appendUserTurn(item, '', [ORCHESTRATOR_AGENT_ID], turnId, updatedAt, {
            agents: promptPlan.agents,
            prompt: promptPlan.prompt,
            userPrompt: promptPlan.agentSnapshots[0]?.promptParts.userMessage || '',
            agentSnapshots: promptPlan.agentSnapshots,
          }, [], {
            kind: 'orchestrator',
            targetAgentIds: [ORCHESTRATOR_AGENT_ID],
            originTurnId,
            dispatchRound,
          })
        : item,
    ));

    try {
      const response = await requestJson<{ streamUrl?: string }>(settings, `/api/conversations/${encodeURIComponent(conversationId)}/turns`, {
        method: 'POST',
        body: JSON.stringify({
          turnId,
          agents: promptPlan.agents,
          prompt: promptPlan.prompt,
          userPrompt: promptPlan.agentSnapshots[0]?.promptParts.userMessage || '',
          agentSnapshots: promptPlan.agentSnapshots,
          agentPrompts: promptPlan.agentPrompts,
          mode: 'parallel',
          approveAll: false,
          denyAll: true,
        }),
      });
      openTurnStream(conversationId, turnId, response.streamUrl, { parseOrchestratorAfterDone: true });
    } catch (error) {
      appendSystemTurn(conversationId, `Orchestrator 调度请求失败：${error instanceof Error ? error.message : String(error)}`, originTurnId, dispatchRound);
      void loadTurnDiffCard(conversationId, originTurnId);
    }
  }

  async function handleOrchestratorTurnDone(conversationId: string, orchestratorTurnId: string) {
    const session = sessionsRef.current.find((item) => item.id === conversationId);
    const turn = session?.turns.find((item) => item.id === orchestratorTurnId);
    const run = turn?.runs.find((item) => item.agent === ORCHESTRATOR_AGENT_ID) || turn?.runs[0];
    if (!session || !turn || !run) return;

    let output;
    try {
      output = parseOrchestratorOutput(run.content);
    } catch (error) {
      appendSystemTurn(
        conversationId,
        `Orchestrator 输出无法解析，群聊调度已停止：${error instanceof Error ? error.message : String(error)}`,
        turn.originTurnId || orchestratorTurnId,
        turn.dispatchRound,
      );
      void loadTurnDiffCard(conversationId, turn.originTurnId || orchestratorTurnId);
      return;
    }

    const dispatchableAgents = uniqueAgentIds(session.introducedAgentIds || [])
      .map((id) => resolveDispatchableAgent(id, customAgents))
      .filter((agent): agent is MentionableAgent => Boolean(agent));
    const agentByName = new Map(dispatchableAgents.map((agent) => [agent.name.trim().toLowerCase(), agent]));
    const originTurnId = turn.originTurnId || orchestratorTurnId;
    const dispatchRound = turn.dispatchRound || 1;
    const dispatchCounts = countDispatchesForOrigin(session, originTurnId);
    const validDispatches = output.dispatches.flatMap((dispatch) => {
      const agent = agentByName.get(dispatch.agentName.trim().toLowerCase());
      if (!agent) return [];
      if ((dispatchCounts.get(agent.id) || 0) >= settings.orchestrator.maxDispatchesPerAgent) return [];
      return { dispatch, agent };
    });
    const ignoredCount = output.dispatches.length - validDispatches.length;
    const displayMessage = ignoredCount > 0
      ? `${output.displayMessage}\n\n已忽略 ${ignoredCount} 个不在当前群聊可调度范围或超过次数限制的调度项。`
      : output.displayMessage;

    if (output.display) {
      appendOrchestratorDisplay(conversationId, orchestratorTurnId, displayMessage, validDispatches.map((item) => item.dispatch));
    }
    if (validDispatches.length === 0) {
      void loadTurnDiffCard(conversationId, originTurnId);
      return;
    }
    await runDispatchTurn(conversationId, originTurnId, dispatchRound, validDispatches);
  }

  async function runDispatchTurn(
    conversationId: string,
    originTurnId: string,
    dispatchRound: number,
    dispatchItems: Array<{ dispatch: OrchestratorDispatch; agent: MentionableAgent }>,
  ) {
    const session = sessionsRef.current.find((item) => item.id === conversationId);
    if (!session) return;
    const turnId = createId('turn');
    const updatedAt = new Date().toISOString();
    const targetAgentIds = uniqueAgentIds(dispatchItems.map((item) => item.agent.id));
    const userMessage = dispatchItems
      .map(({ dispatch }) => `@${dispatch.agentName} ${dispatch.title}\n${dispatch.instruction}`)
      .join('\n\n');
    const userMessagesByAgentId = Object.fromEntries(
      dispatchItems.map(({ dispatch, agent }) => [
        agent.id,
        `调度任务：${dispatch.title}\n\n${dispatch.instruction}`,
      ]),
    );
    const groupChatContext = buildGroupChatContext(session, customAgents, session.introducedAgentIds || targetAgentIds);
    const promptPlan = createPromptPlan({
      selectedAgents: targetAgentIds,
      customAgents,
      conversationId,
      turnId,
      workspacePath: session.workspacePath,
      userMessage,
      groupChatContext,
      mentionedAgentIds: targetAgentIds,
      targetAgentIds,
      userMessagesByAgentId,
      includePromptEnhancements: promptEnhancementsEnabled,
      includePlatformPrompt: false,
      currentTime: updatedAt,
    });

    setSessions((current) => current.map((item) =>
      item.id === conversationId
        ? appendUserTurn(item, '', targetAgentIds, turnId, updatedAt, {
            agents: promptPlan.agents,
            prompt: promptPlan.prompt,
            userPrompt: userMessage,
            agentSnapshots: promptPlan.agentSnapshots,
          }, [], {
            kind: 'dispatch',
            mentionedAgentIds: targetAgentIds,
            targetAgentIds,
            dispatches: dispatchItems.map((item) => item.dispatch),
            originTurnId,
            dispatchRound,
            introducedAgentIds: uniqueAgentIds([...(item.introducedAgentIds || []), ...targetAgentIds]),
            isGroupMode: true,
          })
        : item,
    ));

    try {
      const response = await requestJson<{ streamUrl?: string }>(settings, `/api/conversations/${encodeURIComponent(conversationId)}/turns`, {
        method: 'POST',
        body: JSON.stringify({
          turnId,
          agents: promptPlan.agents,
          prompt: promptPlan.prompt,
          userPrompt: userMessage,
          agentSnapshots: promptPlan.agentSnapshots,
          agentPrompts: promptPlan.agentPrompts,
          mode: 'parallel',
          approveAll: settings.toolApprovalMode === 'allow-all',
          denyAll: settings.toolApprovalMode === 'deny-all',
        }),
      });
      openTurnStream(conversationId, turnId, response.streamUrl, { orchestrateAfterDone: true });
    } catch (error) {
      appendConversationError(conversationId, turnId, error instanceof Error ? error.message : String(error));
    }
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

  function updateSessions(updater: (current: ChatSession[]) => ChatSession[]) {
    const next = updater(sessionsRef.current);
    sessionsRef.current = next;
    setSessions(next);
  }

  function appendSystemTurn(conversationId: string, message: string, originTurnId?: string, dispatchRound?: number) {
    setSessions((current) =>
      current.map((session) =>
        session.id === conversationId
          ? appendSystemTurnToSession(session, message, originTurnId, dispatchRound)
          : session,
      ),
    );
  }

  function userIsReadingConversation(conversationId: string) {
    return (
      mainViewRef.current === 'chat' &&
      activeSessionIdRef.current === conversationId &&
      document.hasFocus()
    );
  }

  function appendOrchestratorDisplay(
    conversationId: string,
    turnId: string,
    displayMessage: string,
    dispatches: OrchestratorDispatch[],
  ) {
    setSessions((current) => {
      const next = current.map((session) => {
        if (session.id !== conversationId) return session;
        const updatedSession = updateOrchestratorTurn(session, turnId, displayMessage, dispatches);
        if (userIsReadingConversation(conversationId)) return { ...updatedSession, unreadCount: 0 };
        return {
          ...updatedSession,
          unreadCount: (updatedSession.unreadCount || 0) + 1,
        };
      });
      sessionsRef.current = next;
      return next;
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

  const readArtifact = useCallback((conversationId: string, path: string): Promise<ArtifactContent> => {
    return requestJson<ProxyEvent>(
      settings,
      `/api/conversations/${encodeURIComponent(conversationId)}/artifacts?path=${encodeURIComponent(path)}`,
    ).then((event) => {
      if (event.type === 'artifact.content' && isArtifactContent(event.artifact)) return event.artifact;
      throw new Error(typeof event.message === 'string' ? event.message : '读取产物失败');
    });
  }, [settings]);

  function updateRightPanelState(patch: Partial<RightPanelState>) {
    setRightPanelState((current) => ({ ...current, ...patch }));
  }

  function handleArtifactAction(artifact: ParsedArtifact, action: ArtifactAction) {
    setRightPanelOpen(true);
    if (action === 'preview') {
      setRightPanelState({
        activeTab: 'preview',
        previewFilePath: artifact.path,
        activeBaseVersionId: undefined,
        activeTargetVersionId: undefined,
      });
      return;
    }
    if (action === 'diff') {
      setRightPanelState({
        activeTab: 'diff',
        activeFilePath: artifact.path,
        activeBaseVersionId: undefined,
        activeTargetVersionId: undefined,
      });
      return;
    }
    if (action === 'edit') {
      setRightPanelState({
        activeTab: 'edit',
        editFilePath: artifact.path,
        activeBaseVersionId: undefined,
        activeTargetVersionId: undefined,
      });
      return;
    }
    setRightPanelState({
      activeTab: 'history',
      activeArtifactPath: artifact.path,
      activeFilePath: artifact.path,
      artifactHistoryFilterPath: artifact.path,
      activeBaseVersionId: undefined,
      activeTargetVersionId: undefined,
    });
  }

  function handleOpenDiff({ path }: { path: string; scope?: 'file' | 'all' }) {
    setRightPanelOpen(true);
    setRightPanelState({
      activeTab: 'diff',
      activeFilePath: path,
      activeBaseVersionId: undefined,
      activeTargetVersionId: undefined,
    });
  }

  function openTurnStream(
    conversationId: string,
    turnId: string,
    streamUrl?: string,
    options: { orchestrateAfterDone?: boolean; parseOrchestratorAfterDone?: boolean } = {},
  ) {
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
      if (options.parseOrchestratorAfterDone) {
        void handleOrchestratorTurnDone(conversationId, turnId);
      } else if (options.orchestrateAfterDone) {
        void runOrchestrator(conversationId, turnId);
      } else {
        void loadTurnDiffCard(conversationId, turnId);
      }
    });
    source.onerror = () => {
      setConnectionError(`SSE 事件流已断开：${apiBaseUrl(settings)}`);
      source.close();
      eventSourcesRef.current.delete(key);
    };
  }

  async function loadTurnDiffCard(conversationId: string, turnId: string) {
    try {
      await createWorkspaceVersion(settings, conversationId, {
        kind: 'agent',
        title: 'Agent 生成版本',
      });
      const diff = await requestWorkspaceDiff(settings, conversationId);
      const firstCodeFile = diff.files.find(isCodeDiffFile);
      const diffCard: TurnDiffCard | undefined = firstCodeFile
        ? {
            file: firstCodeFile,
            summary: diff.summary,
            baseVersionId: diff.baseVersionId,
            targetVersionId: diff.targetVersionId,
            updatedAt: diff.updatedAt,
          }
        : undefined;

      updateSessions((current) => current.map((session) =>
        session.id === conversationId
          ? attachDiffCardToTurn(session, turnId, diffCard)
          : session,
      ));
    } catch (error) {
      console.warn('Failed to load turn diff card', error);
      appendSystemTurn(
        conversationId,
        `无法创建工作区版本或加载 Diff：${error instanceof Error ? error.message : String(error)}`,
        turnId,
      );
    }
  }

  function handleProxyEvent(event: ProxyEvent) {
    if (event.type === 'conversation.created') {
      const createdSession = createSessionFromEvent(event);
      setSessions((current) => dedupeSessions([createdSession, ...current.filter((item) => item.id !== createdSession.id)]));
      resetRightPanelForSession();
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

    setSessions((current) => {
      const next = current.map((session) => {
        if (session.id !== event.conversationId) return session;
        const updatedSession = applyEventToSession(session, event);
        if (event.type !== 'done') return updatedSession;
        if (!eventCreatesVisibleUnread(updatedSession, event)) return updatedSession;
        if (userIsReadingConversation(event.conversationId)) return { ...updatedSession, unreadCount: 0 };
        return {
          ...updatedSession,
          unreadCount: (updatedSession.unreadCount || 0) + 1,
        };
      });
      sessionsRef.current = next;
      return next;
    });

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
          onArtifactAction={handleArtifactAction}
          onOpenDiff={handleOpenDiff}
          onRegenerateRun={regenerateRun}
          onToggleMessageContextPin={toggleMessageContextPin}
          debugMode={settings.debugMode}
          rightPanelOpen={rightPanelOpen}
          onToggleRightPanel={() => setRightPanelOpen((open) => !open)}
          onSelectAgent={selectAgent}
          onRenameSession={renameSession}
        />
      )}
      {mainView === 'chat' && rightPanelOpen ? (
        <RightPanel
          session={activeSession}
          settings={settings}
          state={rightPanelState}
          onStateChange={updateRightPanelState}
        />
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
            status: conversationAgentStatusFromEvent(event, item.status),
          }
        : item,
    ),
    workspacePath: event.workspacePath || session.workspacePath,
    turns,
    updatedAt: now,
  };
}

function conversationAgentStatusFromEvent(event: ProxyEvent, currentStatus: ConversationAgent['status']): ConversationAgent['status'] {
  if (event.type === 'run.started') return 'running';
  if (event.type === 'error') return 'error';
  if (event.type === 'done' || event.type === 'cancelled') return 'idle';
  return currentStatus;
}

function eventCreatesVisibleUnread(session: ChatSession, event: ProxyEvent) {
  const turn = event.turnId ? session.turns.find((item) => item.id === event.turnId) : undefined;
  if (!turn) return true;
  if (turn.kind === 'orchestrator') return Boolean(turn.userMessage.trim() || turn.dispatches?.length);
  if (turn.kind === 'system') return Boolean(turn.userMessage.trim());
  if (turn.targetAgentIds?.length === 0) return Boolean(turn.userMessage.trim() || turn.attachments?.length);
  return true;
}

function resolveSessionDefaultAgentId(session: ChatSession, settingsAgents: string[]) {
  return shouldFollowGlobalDefaultAgent(session)
    ? getDefaultAgentId(settingsAgents)
    : session.defaultAgentId || getDefaultAgentId(settingsAgents);
}

function shouldFollowGlobalDefaultAgent(session: ChatSession) {
  return (
    session.id === DRAFT_SESSION_ID ||
    (!session.isGroupMode &&
      session.turns.length === 0 &&
      (session.introducedAgentIds?.length || 0) <= 1)
  );
}

function applyDefaultAgentToEmptySession(session: ChatSession, defaultAgentId: string): ChatSession {
  if (session.id === DRAFT_SESSION_ID) return session;
  return {
    ...session,
    defaultAgentId,
    agents: [{ agent: defaultAgentId, status: 'unknown' }],
    introducedAgentIds: session.introducedAgentIds?.length ? [defaultAgentId] : session.introducedAgentIds,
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

function isCodeDiffFile(file: WorkspaceDiffFile) {
  if (file.binary) return false;
  return isCodePath(file.path);
}

function isCodePath(path: string) {
  const cleanPath = path.split(/[?#]/)[0].toLowerCase();
  return /\.(tsx?|jsx?|css|scss|sass|less|json|mjs|cjs|vue|svelte|py|rs|go|java|kt|swift|php|rb|cs|cpp|cc|cxx|c|hpp|hh|h|sql|yaml|yml|toml|xml|sh|ps1|bat|cmd|html?)$/.test(cleanPath);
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
  metadata: Partial<Pick<ChatSession, 'defaultAgentId' | 'introducedAgentIds' | 'isGroupMode'>> &
    Partial<Pick<LocalTurn, 'kind' | 'mentionedAgentIds' | 'targetAgentIds' | 'dispatches' | 'originTurnId' | 'dispatchRound'>> = {},
): ChatSession {
  return {
    ...session,
    title: session.turns.length === 0 ? deriveTitle(userMessage) : session.title,
    agents: agents.reduce((items, agent) => ensureAgent(items, agent), session.agents),
    defaultAgentId: metadata.defaultAgentId || session.defaultAgentId,
    introducedAgentIds: metadata.introducedAgentIds || session.introducedAgentIds,
    isGroupMode: typeof metadata.isGroupMode === 'boolean' ? metadata.isGroupMode : session.isGroupMode,
    updatedAt: createdAt,
    turns: [
      ...session.turns,
      {
        id: turnId,
        userMessage,
        kind: metadata.kind || 'user',
        mentionedAgentIds: metadata.mentionedAgentIds,
        targetAgentIds: metadata.targetAgentIds,
        dispatches: metadata.dispatches,
        originTurnId: metadata.originTurnId,
        dispatchRound: metadata.dispatchRound,
        attachments,
        backendPrompt,
        runs: [],
        createdAt,
      },
    ],
  };
}

function clearSessionDiffCards(session: ChatSession): ChatSession {
  if (!session.turns.some((turn) => turn.diffCard)) return session;
  return {
    ...session,
    turns: session.turns.map((turn) =>
      turn.diffCard ? { ...turn, diffCard: undefined } : turn,
    ),
  };
}

function attachDiffCardToTurn(session: ChatSession, turnId: string, diffCard: TurnDiffCard | undefined): ChatSession {
  const targetIndex = session.turns.findIndex((turn) => turn.id === turnId);
  if (targetIndex < 0) return session;
  const hasNewUserTurn = session.turns
    .slice(targetIndex + 1)
    .some((turn) => turn.kind === 'user' && Boolean(turn.userMessage || turn.attachments?.length));
  if (hasNewUserTurn) return session;

  return {
    ...session,
    turns: session.turns.map((turn) =>
      turn.id === turnId ? { ...turn, diffCard } : turn,
    ),
  };
}

function findRunSnapshot(turn: LocalTurn, run: AgentRunView): AgentPromptSnapshot | undefined {
  const snapshots = turn.backendPrompt?.agentSnapshots;
  if (!snapshots?.length) return undefined;
  return (
    snapshots.find((snapshot) => snapshot.agentId === run.agent) ||
    snapshots.find((snapshot) => snapshot.baseAgentId === run.agent)
  );
}

function removeRunFromSession(session: ChatSession, turnId: string, runId: string): ChatSession {
  const turns = session.turns.flatMap((turn) => {
    if (turn.id !== turnId) return [turn];
    const removedRun = turn.runs.find((run) => run.runId === runId);
    const removedSnapshot = removedRun ? findRunSnapshot(turn, removedRun) : undefined;
    const nextRuns = turn.runs.filter((run) => run.runId !== runId);
    if (nextRuns.length === 0 && (turn.kind === 'dispatch' || turn.kind === 'orchestrator') && !turn.userMessage && !turn.attachments?.length) {
      return [];
    }
    const nextTargetAgentIds = nextRuns.length === 0
      ? []
      : turn.targetAgentIds?.filter((agentId) => (
          agentId !== removedRun?.agent &&
          agentId !== removedSnapshot?.agentId &&
          agentId !== removedSnapshot?.baseAgentId
        ));

    return [{
      ...turn,
      targetAgentIds: nextTargetAgentIds,
      runs: nextRuns,
    }];
  });

  return {
    ...session,
    turns,
  };
}

function appendSystemTurnToSession(
  session: ChatSession,
  message: string,
  originTurnId?: string,
  dispatchRound?: number,
): ChatSession {
  const createdAt = new Date().toISOString();
  return {
    ...session,
    updatedAt: createdAt,
    turns: [
      ...session.turns,
      {
        id: createId('turn'),
        userMessage: message,
        kind: 'system',
        originTurnId,
        dispatchRound,
        runs: [],
        createdAt,
      },
    ],
  };
}

function updateOrchestratorTurn(
  session: ChatSession,
  turnId: string,
  displayMessage: string,
  dispatches: OrchestratorDispatch[],
): ChatSession {
  const now = new Date().toISOString();
  return {
    ...session,
    updatedAt: now,
    turns: session.turns.map((turn) =>
      turn.id === turnId
        ? {
            ...turn,
            userMessage: displayMessage,
            dispatches,
          }
        : turn,
    ),
  };
}

function resolveDispatchableAgent(agentId: string, customAgents: CustomAgent[]) {
  return allMentionableAgents(customAgents).find((agent) => agent.id === agentId && !agent.isOrchestrator);
}

function countDispatchesForOrigin(session: ChatSession, originTurnId: string) {
  const counts = new Map<string, number>();
  for (const turn of session.turns) {
    if (turn.originTurnId !== originTurnId || turn.kind !== 'dispatch') continue;
    for (const agentId of turn.targetAgentIds || []) {
      counts.set(agentId, (counts.get(agentId) || 0) + 1);
    }
  }
  return counts;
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
  const receivedNonThoughtText = isTextEvent(event) && !isThoughtEvent(event);

  const updated: AgentRunView = {
    ...base,
    agent,
    content: appendContent ? `${base.content}${text}` : base.content,
    thoughtContent: appendThought ? `${base.thoughtContent}${text}` : base.thoughtContent,
    activeThoughtContent: appendThought
      ? `${base.activeThoughtContent}${text}`
      : receivedNonThoughtText
        ? ''
        : base.activeThoughtContent,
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
      const activityDelta = getSessionLatestMessageTime(right) - getSessionLatestMessageTime(left);
      return activityDelta || parseTime(right.pinnedAt) - parseTime(left.pinnedAt);
    }
    if (left.pinnedAt) return -1;
    if (right.pinnedAt) return 1;
    return getSessionLatestMessageTime(right) - getSessionLatestMessageTime(left);
  });
}

function getSessionLatestMessageTime(session: ChatSession) {
  let latestTime = 0;

  for (const turn of session.turns) {
    latestTime = Math.max(latestTime, parseTime(turn.createdAt));
    for (const run of turn.runs) {
      latestTime = Math.max(latestTime, parseTime(run.updatedAt));
    }
  }

  return latestTime || parseTime(session.updatedAt);
}

function parseTime(value?: string) {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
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

function isPersistableSessionId(sessionId: string) {
  return Boolean(sessionId && sessionId !== DRAFT_SESSION_ID && !sessionId.startsWith('pending_'));
}
