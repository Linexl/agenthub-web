import { ChangeEvent, FormEvent, KeyboardEvent, ReactNode, SyntheticEvent, forwardRef, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Bot,
  CheckCircle2,
  Loader2,
  Paperclip,
  FileText,
  Send,
  ShieldCheck,
  ShieldX,
  Smile,
  Sparkles,
  Square,
  Terminal,
  X,
} from 'lucide-react';
import { formatConversationTime } from '../time';
import {
  allMentionableAgents,
  countConversationAgents,
  ConversationAgentSummary,
  filterVisibleConversationAgents,
  ORCHESTRATOR_AGENT_ID,
  summarizeConversationAgents,
} from '../agenthub';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { Switch } from './ui/switch';
import { HoverCard, HoverCardContent, HoverCardTrigger } from './ui/hover-card';
import { RightPanelToggle } from './RightPanelToggle';
import {
  PermissionCard,
  RunBlock,
  UserTurnBlock,
  resolveRunAgentIdentity,
} from './chat/ChatMessageBlocks';
import type {
  ArtifactContent,
  ChatAttachment,
  ChatSession,
  ConnectionStatus,
  CustomAgent,
  AgentSelection,
  MentionableAgent,
  PermissionDecision,
  SettingsState,
} from '../types';
import { BaseAgentLogo } from './BaseAgentLogo';
import { CustomAgentAvatar } from './AgentAvatar';

type ChatAreaProps = {
  session?: ChatSession;
  settings: SettingsState;
  customAgents: CustomAgent[];
  connectionStatus: ConnectionStatus;
  connectionError: string;
  onSendPrompt: (prompt: string, attachments?: ChatAttachment[], turnId?: string, mentionedAgentIds?: string[]) => void;
  onEnsureUploadSession: () => Promise<ChatSession>;
  onUploadAttachment: (
    conversationId: string,
    turnId: string,
    file: File,
    onProgress: (progress: number) => void,
  ) => Promise<ChatAttachment>;
  onDeleteAttachment: (conversationId: string, attachment: ChatAttachment) => Promise<void>;
  onCancelTask: () => void;
  onPermissionResponse: (params: {
    conversationId: string;
    turnId: string;
    runId: string;
    requestId: string;
    decision: PermissionDecision;
  }) => void;
  onSettingsChange: (patch: Partial<SettingsState>) => void;
  onCreateSession: () => void;
  onReadArtifact: (conversationId: string, path: string) => Promise<ArtifactContent>;
  onRegenerateRun: (params: { conversationId: string; turnId: string; runId: string }) => void;
  onToggleMessageContextPin: (params: { conversationId: string; turnId: string; runId?: string }) => void;
  debugMode: boolean;
  rightPanelOpen: boolean;
  onToggleRightPanel: () => void;
  onSelectAgent: (selection: AgentSelection) => void;
  onRenameSession: (sessionId: string, title: string) => void;
  messageScrollTop?: number;
  onMessageScrollPositionChange: (sessionId: string, scrollTop: number) => void;
};

type AttachmentDraft = {
  localId: string;
  fileName: string;
  size: number;
  mimeType: string;
  objectUrl?: string;
  conversationId?: string;
  uploaded?: ChatAttachment;
  progress: number;
  status: 'uploading' | 'uploaded' | 'error';
  error?: string;
};

type MentionToken = {
  id: string;
  agentId: string;
  start: number;
  end: number;
};

const EMOJI_OPTIONS = [
  '😀',
  '😄',
  '😊',
  '😉',
  '😍',
  '🤔',
  '👍',
  '👏',
  '🙌',
  '💪',
  '🙏',
  '🔥',
  '✨',
  '🎉',
  '✅',
  '🚀',
  '💡',
  '📌',
  '📝',
  '⚠️',
  '❓',
  '❤️',
  '☕',
  '🌟',
];

export function ChatArea({
  session,
  settings,
  customAgents,
  connectionStatus,
  connectionError: _connectionError,
  onSendPrompt,
  onEnsureUploadSession,
  onUploadAttachment,
  onDeleteAttachment,
  onCancelTask,
  onPermissionResponse,
  onSettingsChange,
  onCreateSession,
  onReadArtifact,
  onRegenerateRun,
  onToggleMessageContextPin,
  debugMode,
  rightPanelOpen,
  onToggleRightPanel,
  onSelectAgent,
  onRenameSession,
  messageScrollTop,
  onMessageScrollPositionChange,
}: ChatAreaProps) {
  const [prompt, setPrompt] = useState('');
  const [mentionTokens, setMentionTokens] = useState<MentionToken[]>([]);
  const [mentionPickerOpen, setMentionPickerOpen] = useState(false);
  const [mentionActiveIndex, setMentionActiveIndex] = useState(-1);
  const [attachmentDrafts, setAttachmentDrafts] = useState<AttachmentDraft[]>([]);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const promptHighlightRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const attachmentDraftsRef = useRef<AttachmentDraft[]>([]);
  const skipNextPromptSelectRef = useRef(false);
  const previousSessionIdRef = useRef<string | undefined>();
  const shouldStickToBottomRef = useRef(true);
  const scrollSaveFrameRef = useRef<number | undefined>();
  const uploadTurnIdRef = useRef('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const running = useMemo(
    () => Boolean(session?.turns.some((turn) => turn.runs.some((run) => run.status === 'running'))),
    [session],
  );
  const pendingPermissions = useMemo(() => {
    if (!session) return [];
    return session.turns.flatMap((turn) =>
      turn.runs.flatMap((run) =>
        run.permissions
          .filter((permission) => permission.status === 'pending')
          .map((permission) => ({ turn, run, permission })),
      ),
    );
  }, [session]);
  const conversationAgents = useMemo(
    () => summarizeConversationAgents(session, customAgents),
    [session, customAgents],
  );
  const visibleConversationAgents = useMemo(
    () => filterVisibleConversationAgents(conversationAgents),
    [conversationAgents],
  );
  const agentCounts = useMemo(
    () => countConversationAgents(session, customAgents),
    [session, customAgents],
  );
  const activeAgents = useMemo(
    () => conversationAgents.filter((agent) => agent.active),
    [conversationAgents],
  );
  const mentionableAgents = useMemo(() => allMentionableAgents(customAgents), [customAgents]);
  const mentionedAgentIds = useMemo(
    () => Array.from(new Set(mentionTokens.map((token) => token.agentId))),
    [mentionTokens],
  );
  const availableMentionAgents = useMemo(
    () => mentionableAgents.filter((agent) => !mentionedAgentIds.includes(agent.id)),
    [mentionableAgents, mentionedAgentIds],
  );
  const singleConversationAgent = visibleConversationAgents.length === 1 ? visibleConversationAgents[0] : undefined;
  const connected = connectionStatus === 'connected';
  const uploadedAttachments = attachmentDrafts.flatMap((item) => item.uploaded ? [item.uploaded] : []);
  const uploading = attachmentDrafts.some((item) => item.status === 'uploading');
  const hasAttachmentError = attachmentDrafts.some((item) => item.status === 'error');
  const canSend = Boolean(
    connected &&
      session &&
      !session.id.startsWith('pending_') &&
      !running &&
      !uploading &&
      !hasAttachmentError &&
      (prompt.trim() || uploadedAttachments.length > 0),
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    attachmentDraftsRef.current = attachmentDrafts;
  }, [attachmentDrafts]);

  useEffect(() => {
    return () => {
      attachmentDraftsRef.current.forEach((item) => {
        if (item.objectUrl) URL.revokeObjectURL(item.objectUrl);
      });
      if (scrollSaveFrameRef.current) window.cancelAnimationFrame(scrollSaveFrameRef.current);
    };
  }, []);

  useLayoutEffect(() => {
    const scrollElement = messagesScrollRef.current;
    if (!scrollElement) return;

    const sessionChanged = previousSessionIdRef.current !== session?.id;
    previousSessionIdRef.current = session?.id;

    if (sessionChanged || shouldStickToBottomRef.current) {
      requestAnimationFrame(() => {
        if (sessionChanged && messageScrollTop !== undefined) {
          scrollElement.scrollTop = Math.min(
            messageScrollTop,
            Math.max(0, scrollElement.scrollHeight - scrollElement.clientHeight),
          );
          const distanceToBottom = scrollElement.scrollHeight - scrollElement.scrollTop - scrollElement.clientHeight;
          shouldStickToBottomRef.current = distanceToBottom < 120;
          return;
        }

        scrollElement.scrollTop = scrollElement.scrollHeight;
        shouldStickToBottomRef.current = true;
      });
    }
  }, [session?.id, session?.updatedAt, session?.turns.length]);

  useLayoutEffect(() => {
    setEditingTitle(false);
    setDraftTitle(session?.title || '');
  }, [session?.id, session?.title]);

  useEffect(() => {
    if (!mentionPickerOpen) return;
    setMentionActiveIndex(-1);
  }, [availableMentionAgents.length, mentionPickerOpen]);

  useEffect(() => {
    if (!mentionPickerOpen) return;

    function handleWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (event.isComposing) return;
      handleMentionPickerKeyboardEvent(event);
    }

    window.addEventListener('keydown', handleWindowKeyDown, true);
    return () => window.removeEventListener('keydown', handleWindowKeyDown, true);
  }, [availableMentionAgents, mentionActiveIndex, mentionPickerOpen]);

  function handleMessagesScroll() {
    const scrollElement = messagesScrollRef.current;
    if (!scrollElement) return;
    const distanceToBottom = scrollElement.scrollHeight - scrollElement.scrollTop - scrollElement.clientHeight;
    shouldStickToBottomRef.current = distanceToBottom < 120;
    const sessionId = session?.id;
    if (!sessionId || sessionId === 'draft_new_session' || sessionId.startsWith('pending_')) return;
    if (scrollSaveFrameRef.current) window.cancelAnimationFrame(scrollSaveFrameRef.current);
    scrollSaveFrameRef.current = window.requestAnimationFrame(() => {
      scrollSaveFrameRef.current = undefined;
      onMessageScrollPositionChange(sessionId, scrollElement.scrollTop);
    });
  }

  function sendCurrentPrompt() {
    if (!canSend) return;
    const turnId = uploadTurnIdRef.current || undefined;
    onSendPrompt(prompt, uploadedAttachments, turnId, mentionedAgentIds);
    attachmentDrafts.forEach((item) => {
      if (item.objectUrl) URL.revokeObjectURL(item.objectUrl);
    });
    setAttachmentDrafts([]);
    uploadTurnIdRef.current = '';
    setPrompt('');
    setMentionTokens([]);
    setMentionPickerOpen(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    sendCurrentPrompt();
  }

  function handlePromptKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (mentionPickerOpen && event.key === 'Escape') {
      event.preventDefault();
      setMentionPickerOpen(false);
      return;
    }
    if (event.nativeEvent.isComposing) return;
    if (handleMentionPickerKeyboardEvent(event)) return;
    if (handleMentionKeyDown(event)) return;
    if (event.key !== 'Enter' || event.shiftKey) return;
    event.preventDefault();
    sendCurrentPrompt();
  }

  function handleMentionPickerKeyboardEvent(event: Pick<KeyboardEvent<HTMLTextAreaElement> | globalThis.KeyboardEvent, 'key' | 'preventDefault' | 'stopPropagation'>) {
    if (!mentionPickerOpen) return false;
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter' && event.key !== 'Escape') return false;

    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      setMentionPickerOpen(false);
      return true;
    }

    if (availableMentionAgents.length === 0) return true;

    if (event.key === 'Enter') {
      addMention(availableMentionAgents[Math.max(0, Math.min(mentionActiveIndex, availableMentionAgents.length - 1))]);
      return true;
    }

    const direction = event.key === 'ArrowDown' ? 1 : -1;
    setMentionActiveIndex((current) => {
      if (current < 0) return direction > 0 ? 0 : availableMentionAgents.length - 1;
      const next = current + direction;
      if (next < 0) return availableMentionAgents.length - 1;
      if (next >= availableMentionAgents.length) return 0;
      return next;
    });
    return true;
  }

  function handleMentionKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const textarea = event.currentTarget;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    if ((event.key === 'Backspace' || event.key === 'Delete') && start !== end) {
      const adjusted = expandSelectionToMentionEdges(start, end, mentionTokens);
      if (adjusted.start !== start || adjusted.end !== end) {
        event.preventDefault();
        replacePromptRange(adjusted.start, adjusted.end, '');
        return true;
      }
      return false;
    }

    if (event.key === 'Backspace') {
      const mention = findMentionForBackspace(start, mentionTokens);
      if (!mention) return false;
      event.preventDefault();
      replacePromptRange(mention.start, mention.end, '');
      return true;
    }

    if (event.key === 'Delete') {
      if (!isCursorBeforeMention(start, mentionTokens)) return false;
      event.preventDefault();
      return true;
    }

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const nextCursor = getMentionNavigationCursor(start, end, event.key, mentionTokens);
      if (nextCursor === undefined) return false;
      event.preventDefault();
      setPromptCursor(nextCursor);
      return true;
    }

    return false;
  }

  function handlePromptChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const nextPrompt = event.target.value;
    setMentionTokens((current) => updateMentionTokens(prompt, nextPrompt, current));
    setPrompt(nextPrompt);
    const cursor = event.target.selectionStart;
    if (isMentionTrigger(nextPrompt, cursor)) {
      setMentionActiveIndex(-1);
      setMentionPickerOpen(true);
    }
  }

  function handlePromptScroll() {
    if (!promptHighlightRef.current || !promptTextareaRef.current) return;
    promptHighlightRef.current.scrollTop = promptTextareaRef.current.scrollTop;
    promptHighlightRef.current.scrollLeft = promptTextareaRef.current.scrollLeft;
  }

  function handlePromptSelect(event: SyntheticEvent<HTMLTextAreaElement>) {
    if (skipNextPromptSelectRef.current) {
      skipNextPromptSelectRef.current = false;
      return;
    }
    const textarea = event.currentTarget;
    const adjusted = normalizeSelectionAroundMentions(
      textarea.selectionStart,
      textarea.selectionEnd,
      mentionTokens,
    );
    if (!adjusted || (adjusted.start === textarea.selectionStart && adjusted.end === textarea.selectionEnd)) return;
    requestAnimationFrame(() => {
      promptTextareaRef.current?.setSelectionRange(adjusted.start, adjusted.end);
    });
  }

  function addMention(agent: MentionableAgent) {
    setMentionPickerOpen(false);
    const cursor = promptTextareaRef.current?.selectionStart ?? prompt.length;
    const insertion = insertMentionToken(prompt, cursor, agent.name);
    const nextPrompt = insertion.text;
    const nextCursorPosition = insertion.end;
    const shiftedTokens = updateMentionTokens(prompt, nextPrompt, mentionTokens);
    setMentionTokens([
      ...shiftedTokens,
      {
        id: createLocalId('mention'),
        agentId: agent.id,
        start: insertion.start,
        end: insertion.end,
      },
    ]);
    setPrompt(nextPrompt);
    requestAnimationFrame(() => {
      promptTextareaRef.current?.focus();
      skipNextPromptSelectRef.current = true;
      promptTextareaRef.current?.setSelectionRange(nextCursorPosition, nextCursorPosition);
    });
  }

  function insertEmoji(emoji: string) {
    const textarea = promptTextareaRef.current;
    if (!textarea) {
      setMentionTokens((current) => updateMentionTokens(prompt, `${prompt}${emoji}`, current));
      setPrompt((current) => `${current}${emoji}`);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const nextPrompt = `${prompt.slice(0, start)}${emoji}${prompt.slice(end)}`;
    setMentionTokens((current) => updateMentionTokens(prompt, nextPrompt, current));
    setPrompt(nextPrompt);

    requestAnimationFrame(() => {
      textarea.focus();
      const nextCursorPosition = start + emoji.length;
      textarea.setSelectionRange(nextCursorPosition, nextCursorPosition);
    });
  }

  function replacePromptRange(start: number, end: number, replacement: string) {
    const nextPrompt = `${prompt.slice(0, start)}${replacement}${prompt.slice(end)}`;
    const nextCursor = start + replacement.length;
    setMentionTokens((current) => updateMentionTokens(prompt, nextPrompt, current));
    setPrompt(nextPrompt);
    requestAnimationFrame(() => setPromptCursor(nextCursor));
  }

  function setPromptCursor(cursor: number) {
    promptTextareaRef.current?.focus();
    skipNextPromptSelectRef.current = true;
    promptTextareaRef.current?.setSelectionRange(cursor, cursor);
  }

  async function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length || !connected || running) return;

    const turnId = uploadTurnIdRef.current || createLocalId('turn');
    uploadTurnIdRef.current = turnId;

    let uploadSession: ChatSession;
    try {
      uploadSession = await onEnsureUploadSession();
    } catch (error) {
      const message = error instanceof Error ? error.message : '创建会话失败';
      setAttachmentDrafts((current) => [
        ...current,
        ...files.map((file) => createFailedDraft(file, message)),
      ]);
      return;
    }

    for (const file of files) {
      const localId = createLocalId('att');
      const draft = createUploadingDraft(localId, uploadSession.id, file);
      setAttachmentDrafts((current) => [...current, draft]);
      onUploadAttachment(uploadSession.id, turnId, file, (progress) => {
        setAttachmentDrafts((current) =>
          current.map((item) => item.localId === localId ? { ...item, progress } : item),
        );
      })
        .then((attachment) => {
          setAttachmentDrafts((current) =>
            current.map((item) =>
              item.localId === localId
                ? { ...item, uploaded: attachment, progress: 100, status: 'uploaded' }
                : item,
            ),
          );
        })
        .catch((error) => {
          setAttachmentDrafts((current) =>
            current.map((item) =>
              item.localId === localId
                ? {
                    ...item,
                    progress: 0,
                    status: 'error',
                    error: error instanceof Error ? error.message : '上传失败',
                  }
                : item,
            ),
          );
        });
    }
  }

  function removeAttachment(draft: AttachmentDraft) {
    if (draft.objectUrl) URL.revokeObjectURL(draft.objectUrl);
    setAttachmentDrafts((current) => current.filter((item) => item.localId !== draft.localId));
    if (draft.uploaded && draft.conversationId) {
      onDeleteAttachment(draft.conversationId, draft.uploaded);
    }
  }

  function respondToPermission(params: {
    conversationId: string;
    turnId: string;
    runId: string;
    requestId: string;
    decision: PermissionDecision;
  }) {
    onPermissionResponse({
      ...params,
    });
  }

  function startTitleEditing() {
    if (!session || session.id === 'draft_new_session' || session.id.startsWith('pending_')) return;
    setDraftTitle(session.title);
    setEditingTitle(true);
  }

  function commitTitleEditing() {
    if (!session) return;
    const nextTitle = draftTitle.trim().replace(/\s+/g, ' ');
    if (nextTitle) onRenameSession(session.id, nextTitle);
    setDraftTitle(nextTitle || session.title);
    setEditingTitle(false);
  }

  function cancelTitleEditing() {
    setDraftTitle(session?.title || '');
    setEditingTitle(false);
  }

  return (
    <main className="flex h-screen min-w-0 flex-1 flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-border px-6">
        <div className="min-w-0">
          <div className="flex h-6 max-w-full items-center">
            {editingTitle ? (
              <input
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
                onBlur={commitTitleEditing}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    commitTitleEditing();
                  }
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    cancelTitleEditing();
                  }
                }}
                autoFocus
                className="h-6 max-w-full rounded-md border border-border bg-background px-1.5 py-0 text-base font-semibold leading-6 outline-none focus:ring-2 focus:ring-ring"
              />
            ) : (
              <button
                type="button"
                onClick={startTitleEditing}
                disabled={!session || session.id === 'draft_new_session' || session.id.startsWith('pending_')}
                className="block h-6 max-w-full truncate rounded px-0.5 text-left text-base font-semibold leading-6 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-transparent"
                title={session?.title || '未选择会话'}
                aria-label="编辑会话标题"
              >
                {session?.title || '未选择会话'}
              </button>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              {singleConversationAgent ? (
                <button
                  type="button"
                  onClick={() => onSelectAgent(selectionForConversationAgent(singleConversationAgent))}
                  className="inline-flex h-6 max-w-48 items-center gap-1.5 rounded px-1 py-0.5 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`打开 ${singleConversationAgent.name} 设置`}
                >
                  <AgentListAvatar agent={singleConversationAgent} className="h-4 w-4 rounded" iconClassName="h-2.5 w-2.5 text-white" />
                  <span className="max-w-40 truncate">{singleConversationAgent.name}</span>
                </button>
              ) : (
                <>
                  <div className={`h-2 w-2 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`} />
                  <AgentListHoverCard
                    agents={visibleConversationAgents}
                    emptyText="当前会话暂无 Agent"
                    summaryText={`当前对话共有 ${agentCounts.total} 个 agent`}
                    onSelectAgent={onSelectAgent}
                  >
                    <span className="inline-flex h-6 cursor-default items-center rounded px-1 py-0.5 hover:bg-muted">
                      {agentCounts.total} agents
                    </span>
                  </AgentListHoverCard>
                  {agentCounts.active > 0 ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                  <AgentListHoverCard
                    agents={activeAgents}
                    emptyText="当前没有运行中的 Agent"
                    summaryText={`当前对话共有 ${agentCounts.active} 个运行中 agent`}
                    onSelectAgent={onSelectAgent}
                    orchestratorAvatar={settings.orchestrator}
                  >
                    <span className="inline-flex h-6 cursor-default items-center rounded px-1 py-0.5 hover:bg-muted">
                      {agentCounts.active} active
                    </span>
                  </AgentListHoverCard>
                </>
              )}
            </div>
            <span>·</span>
            <span>{session ? `创建于 ${formatConversationTime(session.createdAt)}` : '未选择会话'}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {running ? (
            <button
              onClick={onCancelTask}
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm transition-colors hover:bg-accent"
            >
              <Square className="h-4 w-4" />
              取消
            </button>
          ) : null}
          <RightPanelToggle open={rightPanelOpen} onToggle={onToggleRightPanel} />
        </div>
      </header>

      <div
        ref={messagesScrollRef}
        onScroll={handleMessagesScroll}
        className="chat-scrollbar min-h-0 flex-1 overflow-auto [scrollbar-gutter:stable]"
      >
        <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
          {!session ? (
            <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
              请先创建会话，以启动本地 AgentHub 工作区。
            </div>
          ) : session.turns.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-6">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Terminal className="h-4 w-4" />
                就绪
              </div>
              <p className="text-sm text-muted-foreground">
                发送第一条消息后会创建后端工作区并启动 acpx。
              </p>
            </div>
          ) : (
            session.turns.map((turn) => {
              const hideUserTurn =
                (turn.kind === 'dispatch' && !turn.userMessage && !turn.attachments?.length) ||
                (turn.kind === 'orchestrator' && !turn.userMessage && !turn.dispatches?.length);
              return (
                <section key={turn.id} className="space-y-4 px-11">
                  {hideUserTurn ? null : (
                    <UserTurnBlock
                      turn={turn}
                      orchestratorAvatar={settings.orchestrator}
                      nowMs={nowMs}
                      conversationId={session.id}
                      onToggleContextPin={onToggleMessageContextPin}
                    />
                  )}
                  <div className="space-y-1">
                    {turn.kind === 'orchestrator' || turn.kind === 'system' || turn.targetAgentIds?.length === 0 ? null : turn.runs.length === 0 ? (
                      <div className="relative">
                        <div className="absolute -left-11 top-0 flex h-8 w-8 items-center justify-center rounded-lg bg-purple-500">
                          <Bot className="h-4 w-4 text-white" />
                        </div>
                        <div className="min-w-0 w-fit max-w-full">
                          <div className="mb-2 flex items-baseline gap-2">
                            <span className="text-base font-medium leading-none">AgentHub</span>
                            <span className="text-xs leading-none text-muted-foreground">工作中</span>
                          </div>
                          <div className="flex min-h-[2.75rem] w-fit items-center rounded-2xl rounded-tl-md border border-border bg-card px-4 py-3">
                            <div className="flex items-center gap-1">
                              <div className="h-2 w-2 animate-bounce rounded-full bg-gray-400" />
                              <div className="h-2 w-2 animate-bounce rounded-full bg-gray-400 [animation-delay:150ms]" />
                              <div className="h-2 w-2 animate-bounce rounded-full bg-gray-400 [animation-delay:300ms]" />
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      turn.runs.map((run) => (
                        <RunBlock
                          key={run.runId}
                          run={run}
                          backendPrompt={turn.backendPrompt}
                          customAgents={customAgents}
                          debugMode={debugMode}
                          showThoughtProcess={settings.showThoughtProcess}
                          nowMs={nowMs}
                          conversationId={session.id}
                          orchestratorAvatar={settings.orchestrator}
                          onReadArtifact={onReadArtifact}
                          turnId={turn.id}
                          onRegenerate={() => onRegenerateRun({ conversationId: session.id, turnId: turn.id, runId: run.runId })}
                          onToggleContextPin={onToggleMessageContextPin}
                        />
                      ))
                    )}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>

      <form
        onSubmit={submit}
        className="shrink-0 overflow-y-auto border-t border-border [scrollbar-gutter:stable]"
      >
        <div className="mx-auto max-w-4xl px-4 py-4 sm:px-6">
          <div className="mx-11 rounded-xl border border-border bg-card">
          {session && pendingPermissions.length > 0 ? (
            <div className="space-y-3 border-b border-border bg-amber-50/60 p-3">
              {pendingPermissions.map(({ turn, run, permission }) => (
                <PermissionCard
                  key={permission.request.requestId}
                  titlePrefix={resolveRunAgentIdentity({
                    agent: run.agent,
                    backendPrompt: turn.backendPrompt,
                    customAgents,
                  }).name}
                  permission={permission}
                  disabled={false}
                  onDecision={(decision) =>
                    respondToPermission({
                      conversationId: session.id,
                      turnId: turn.id,
                      runId: run.runId,
                      requestId: permission.request.requestId,
                      decision,
                    })
                  }
                />
              ))}
            </div>
          ) : null}
          {attachmentDrafts.length > 0 ? (
            <div className="border-b border-border px-3 py-3">
              <div className="grid gap-2 sm:grid-cols-2">
                {attachmentDrafts.map((draft) => (
                  <AttachmentDraftCard
                    key={draft.localId}
                    draft={draft}
                    onRemove={() => removeAttachment(draft)}
                  />
                ))}
              </div>
            </div>
          ) : null}
          <div className="relative min-h-[96px]">
            <MentionHighlight ref={promptHighlightRef} prompt={prompt} tokens={mentionTokens} />
            <textarea
              ref={promptTextareaRef}
              value={prompt}
              onChange={handlePromptChange}
              onKeyDown={handlePromptKeyDown}
              onScroll={handlePromptScroll}
              onSelect={handlePromptSelect}
              placeholder={session ? '输入消息，使用 @ 提及 Agent' : '请先创建会话。'}
              className="relative z-10 min-h-[96px] w-full resize-none bg-transparent px-4 py-3 text-sm text-transparent caret-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2">
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={handleFileInputChange}
                />
                <button
                  type="button"
                  className="rounded-lg p-2 transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                  title="附件"
                  disabled={!connected || running}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip className="h-4 w-4" />
                </button>
                <Popover open={mentionPickerOpen} onOpenChange={setMentionPickerOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="rounded-lg p-2 transition-colors hover:bg-accent"
                      title="提及 Agent"
                      onClick={() => setMentionPickerOpen(true)}
                    >
                      <AtSign className="h-4 w-4" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    side="top"
                    sideOffset={10}
                    className="w-72 p-1.5"
                    onCloseAutoFocus={(event) => {
                      event.preventDefault();
                      promptTextareaRef.current?.focus();
                    }}
                  >
                    <AgentMentionList
                      agents={availableMentionAgents}
                      selectedCount={mentionedAgentIds.length}
                      activeIndex={mentionActiveIndex}
                      onActiveIndexChange={setMentionActiveIndex}
                      onSelect={addMention}
                    />
                  </PopoverContent>
                </Popover>
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" className="rounded-lg p-2 transition-colors hover:bg-accent" title="表情">
                      <Smile className="h-4 w-4" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" side="top" sideOffset={10} className="w-64 p-2">
                    <div className="grid grid-cols-6 gap-1" aria-label="表情选择">
                      {EMOJI_OPTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => insertEmoji(emoji)}
                          className="flex h-9 w-9 items-center justify-center rounded-md text-lg transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                          aria-label={`插入表情 ${emoji}`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={settings.toolApprovalMode}
                  onValueChange={(value) =>
                    onSettingsChange({
                      toolApprovalMode: value === 'deny-all' ? 'deny-all' : 'allow-all',
                    })
                  }
                >
                  <SelectTrigger
                    size="sm"
                    aria-label="自动批准工具调用"
                    className="h-8 w-[156px] bg-background text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="allow-all">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      <span>允许所有操作</span>
                    </SelectItem>
                    <SelectItem value="deny-all">
                      <ShieldX className="h-4 w-4 text-red-600" />
                      <span>拒绝所有操作</span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {debugMode ? (
                <label
                  className="flex h-8 items-center gap-2 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                  title="控制平台、每轮对话和自定义 Agent Prompt 是否拼接发送"
                >
                  <Sparkles className="h-4 w-4 text-muted-foreground" />
                  <span>附加提示词</span>
                  <Switch
                    checked={settings.promptEnhancementsEnabled}
                    onCheckedChange={(checked) => onSettingsChange({ promptEnhancementsEnabled: checked })}
                    aria-label="附加提示词"
                  />
                </label>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              {!session ? (
                <button
                  type="button"
                  onClick={onCreateSession}
                  disabled={!connected}
                  className="rounded-md border border-border px-4 py-2 text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  新建会话
                </button>
              ) : null}
              <button
                type="submit"
                disabled={!canSend}
                className="flex items-center gap-2 rounded-lg bg-blue-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                发送
              </button>
            </div>
          </div>
          </div>
        </div>
      </form>
    </main>
  );
}

function AgentListHoverCard({
  agents,
  emptyText,
  summaryText,
  onSelectAgent,
  orchestratorAvatar,
  children,
}: {
  agents: ConversationAgentSummary[];
  emptyText: string;
  summaryText: string;
  onSelectAgent: (selection: AgentSelection) => void;
  orchestratorAvatar?: Pick<SettingsState['orchestrator'], 'avatarIcon' | 'avatarColor'>;
  children: ReactNode;
}) {
  return (
    <HoverCard openDelay={120} closeDelay={160}>
      <HoverCardTrigger asChild>{children}</HoverCardTrigger>
      <HoverCardContent align="start" sideOffset={8} className="w-56 p-1.5 shadow-lg">
        {agents.length > 0 ? (
          <>
            <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
              {summaryText}
            </div>
            <div className="max-h-56 overflow-y-auto">
              {agents.map((agent) => (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => onSelectAgent(selectionForConversationAgent(agent))}
                  className="flex h-10 w-full items-center gap-2 rounded-md px-2 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                >
                  <AgentListAvatar agent={agent} orchestratorAvatar={orchestratorAvatar} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{agent.name}</div>
                    {agent.active ? (
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-blue-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                        运行中
                      </div>
                    ) : null}
                  </div>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="px-3 py-2 text-sm text-muted-foreground">{emptyText}</div>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}

function AgentMentionList({
  agents,
  selectedCount,
  activeIndex,
  onActiveIndexChange,
  onSelect,
}: {
  agents: MentionableAgent[];
  selectedCount: number;
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onSelect: (agent: MentionableAgent) => void;
}) {
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (activeIndex < 0) return;
    activeItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (agents.length === 0) {
    return (
      <div className="px-3 py-2 text-sm text-muted-foreground">
        {selectedCount > 0 ? '可选 Agent 已全部提及。' : '暂无可提及 Agent。'}
      </div>
    );
  }

  return (
    <div
      className="max-h-72 overflow-y-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="listbox"
      aria-label="选择要提及的 Agent"
    >
      {agents.map((agent, index) => (
        <button
          key={agent.id}
          ref={index === activeIndex ? activeItemRef : undefined}
          type="button"
          role="option"
          aria-selected={index === activeIndex}
          onMouseEnter={() => onActiveIndexChange(index)}
          onClick={() => onSelect(agent)}
          className={`flex h-12 w-full items-stretch gap-2 rounded-md px-2 py-1.5 text-left transition-colors focus-visible:outline-none ${
            index === activeIndex ? 'bg-accent text-accent-foreground' : ''
          }`}
        >
          <AgentMentionAvatar agent={agent} />
          <span className="flex min-w-0 flex-1 flex-col justify-center">
            <span className="block truncate text-sm font-medium leading-5">@{agent.name}</span>
            <span className="block truncate text-xs leading-4 text-muted-foreground">
              {agent.description}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

function AgentMentionAvatar({ agent }: { agent: MentionableAgent }) {
  if (agent.customAgent) {
    return (
      <CustomAgentAvatar
        agent={agent.customAgent}
        className="h-full w-9 rounded-md"
        iconClassName="h-3.5 w-3.5 text-white"
      />
    );
  }
  return <BaseAgentLogo agentId={agent.baseAgentId} className="h-full w-9 rounded-md" />;
}

function selectionForConversationAgent(agent: ConversationAgentSummary): AgentSelection {
  if (agent.id === ORCHESTRATOR_AGENT_ID) return { type: 'orchestrator' };
  return agent.customAgent
    ? { type: 'custom', id: agent.id }
    : { type: 'base', id: agent.baseAgentId || agent.id };
}

function AgentListAvatar({
  agent,
  orchestratorAvatar,
  className = 'h-7 w-7 rounded-md',
  iconClassName = 'h-3.5 w-3.5 text-white',
}: {
  agent: ConversationAgentSummary;
  orchestratorAvatar?: Pick<SettingsState['orchestrator'], 'avatarIcon' | 'avatarColor'>;
  className?: string;
  iconClassName?: string;
}) {
  if (agent.id === ORCHESTRATOR_AGENT_ID && orchestratorAvatar) {
    return (
      <CustomAgentAvatar
        agent={{
          name: 'Orchestrator',
          avatarIcon: orchestratorAvatar.avatarIcon,
          avatarColor: orchestratorAvatar.avatarColor,
        }}
        className={className}
        iconClassName={iconClassName}
      />
    );
  }

  if (agent.customAgent) {
    return (
      <CustomAgentAvatar
        agent={agent.customAgent}
        className={className}
        iconClassName={iconClassName}
      />
    );
  }

  if (agent.baseAgentId) {
    return <BaseAgentLogo agentId={agent.baseAgentId} className={className} />;
  }

  return (
    <div className={`flex shrink-0 items-center justify-center bg-purple-500 ${className}`}>
      <Bot className={iconClassName} />
    </div>
  );
}

function AttachmentDraftCard({
  draft,
  onRemove,
}: {
  draft: AttachmentDraft;
  onRemove: () => void;
}) {
  const isImage = draft.mimeType.startsWith('image/');
  const statusLabel =
    draft.status === 'uploading'
      ? `上传中 ${draft.progress}%`
      : draft.status === 'error'
        ? draft.error || '上传失败'
        : '已上传';

  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-background p-2">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
        {isImage && draft.objectUrl ? (
          <img src={draft.objectUrl} alt={draft.fileName} className="h-full w-full object-cover" />
        ) : (
          <FileText className="h-5 w-5 text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{draft.fileName}</div>
        <div className={`mt-0.5 truncate text-xs ${draft.status === 'error' ? 'text-red-600' : 'text-muted-foreground'}`}>
          {formatFileSize(draft.size)} · {statusLabel}
        </div>
        {draft.status === 'uploading' ? (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-blue-500 transition-all" style={{ width: `${draft.progress}%` }} />
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        title="删除附件"
        aria-label="删除附件"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function createUploadingDraft(localId: string, conversationId: string, file: File): AttachmentDraft {
  return {
    localId,
    conversationId,
    fileName: file.name,
    size: file.size,
    mimeType: file.type || 'application/octet-stream',
    objectUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
    progress: 0,
    status: 'uploading',
  };
}

function createFailedDraft(file: File, error: string): AttachmentDraft {
  return {
    localId: createLocalId('att'),
    fileName: file.name,
    size: file.size,
    mimeType: file.type || 'application/octet-stream',
    objectUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
    progress: 0,
    status: 'error',
    error,
  };
}

function createLocalId(prefix: string) {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function formatFileSize(size: number) {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  if (size >= 1024) return `${Math.ceil(size / 1024)} KB`;
  return `${size} B`;
}

const MentionHighlight = forwardRef<HTMLDivElement, { prompt: string; tokens: MentionToken[] }>(
  function MentionHighlight({ prompt, tokens }, ref) {
    return (
      <div
        ref={ref}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden whitespace-pre-wrap break-words px-4 py-3 text-sm text-foreground"
      >
        {renderMentionPieces(prompt, tokens)}
      </div>
    );
  },
);

function renderMentionPieces(text: string, tokens: MentionToken[]) {
  const pieces = splitMentionPieces(text, tokens);
  if (pieces.length === 0) return null;

  return pieces.map((piece, index) => (
    piece.token ? (
      <span
        key={`${piece.text}-${index}`}
        className="rounded bg-blue-50 font-medium text-blue-700"
      >
        {piece.text}
      </span>
    ) : (
      <span key={`${piece.text}-${index}`}>{piece.text}</span>
    )
  ));
}

function splitMentionPieces(text: string, tokens: MentionToken[]) {
  const sortedTokens = normalizeMentionTokens(tokens, text.length);
  const pieces: Array<{ text: string; token?: MentionToken }> = [];
  let cursor = 0;

  sortedTokens.forEach((token) => {
    if (cursor < token.start) {
      pieces.push({ text: text.slice(cursor, token.start) });
    }
    pieces.push({ text: text.slice(token.start, token.end), token });
    cursor = token.end;
  });

  if (cursor < text.length) {
    pieces.push({ text: text.slice(cursor) });
  }
  return pieces;
}

function normalizeMentionTokens(tokens: MentionToken[], textLength: number) {
  return tokens
    .filter((token) => token.start >= 0 && token.end > token.start && token.end <= textLength)
    .sort((left, right) => left.start - right.start);
}

function findMentionContainingCursor(cursor: number, tokens: MentionToken[]) {
  return tokens.find((token) => cursor > token.start && cursor < token.end);
}

function findMentionForBackspace(cursor: number, tokens: MentionToken[]) {
  if (cursor <= 0) return undefined;
  return tokens.find((token) => cursor > token.start && cursor <= token.end);
}

function isCursorBeforeMention(cursor: number, tokens: MentionToken[]) {
  return tokens.some((token) => cursor >= token.start && cursor < token.end);
}

function normalizeSelectionAroundMentions(start: number, end: number, tokens: MentionToken[]) {
  if (start === end) {
    const range = findMentionContainingCursor(start, tokens);
    if (!range) return undefined;
    const nextCursor = start - range.start < range.end - start ? range.start : range.end;
    return { start: nextCursor, end: nextCursor };
  }

  return expandSelectionToMentionEdges(start, end, tokens);
}

function expandSelectionToMentionEdges(start: number, end: number, tokens: MentionToken[]) {
  let nextStart = start;
  let nextEnd = end;

  tokens.forEach((range) => {
    const overlaps = nextStart < range.end && nextEnd > range.start;
    if (!overlaps) return;
    nextStart = Math.min(nextStart, range.start);
    nextEnd = Math.max(nextEnd, range.end);
  });

  return { start: nextStart, end: nextEnd };
}

function getMentionNavigationCursor(
  start: number,
  end: number,
  key: 'ArrowLeft' | 'ArrowRight',
  tokens: MentionToken[],
) {
  if (start !== end) return undefined;

  if (key === 'ArrowLeft') {
    const inside = tokens.find((range) => start > range.start && start <= range.end);
    if (inside) return inside.start;
    return undefined;
  }

  const inside = tokens.find((range) => start >= range.start && start < range.end);
  if (inside) return inside.end;
  return undefined;
}

function isMentionTrigger(text: string, cursor: number) {
  const beforeCursor = text.slice(0, cursor);
  return beforeCursor.endsWith('@') && isMentionBoundary(beforeCursor[beforeCursor.length - 2]);
}

function insertMentionToken(text: string, cursor: number, agentName: string) {
  const beforeCursor = text.slice(0, cursor);
  const afterCursor = text.slice(cursor);
  const hasActiveTrigger = beforeCursor.endsWith('@') && isMentionBoundary(beforeCursor[beforeCursor.length - 2]);
  const prefix = hasActiveTrigger ? beforeCursor.slice(0, -1) : beforeCursor;
  const mentionText = `@${agentName} `;
  const start = prefix.length;
  const end = start + mentionText.length;
  return {
    text: `${prefix}${mentionText}${afterCursor}`,
    start,
    end,
  };
}

function isMentionBoundary(char: string | undefined) {
  return !char || /\s|[，。！？、；：,.!?;:()[\]{}"'`]/.test(char);
}

function updateMentionTokens(previousText: string, nextText: string, tokens: MentionToken[]) {
  const change = diffTextChange(previousText, nextText);
  const removedLength = change.previousEnd - change.start;
  const insertedLength = change.nextEnd - change.start;
  const delta = insertedLength - removedLength;
  const isInsertion = removedLength === 0 && insertedLength > 0;

  return tokens.flatMap((token) => {
    if (token.end <= change.start) return [token];
    if (isInsertion && token.end === change.start) return [token];
    if (isInsertion && token.start >= change.start) {
      return [{ ...token, start: token.start + delta, end: token.end + delta }];
    }
    if (!isInsertion && token.start >= change.previousEnd) {
      return [{ ...token, start: token.start + delta, end: token.end + delta }];
    }
    return [];
  });
}

function diffTextChange(previousText: string, nextText: string) {
  let start = 0;
  while (
    start < previousText.length &&
    start < nextText.length &&
    previousText[start] === nextText[start]
  ) {
    start += 1;
  }

  let previousEnd = previousText.length;
  let nextEnd = nextText.length;
  while (
    previousEnd > start &&
    nextEnd > start &&
    previousText[previousEnd - 1] === nextText[nextEnd - 1]
  ) {
    previousEnd -= 1;
    nextEnd -= 1;
  }

  return { start, previousEnd, nextEnd };
}
