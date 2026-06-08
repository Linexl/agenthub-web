import { FormEvent, KeyboardEvent, useMemo, useRef } from 'react';
import {
  allMentionableAgents,
  countConversationAgents,
  filterVisibleConversationAgents,
  summarizeConversationAgents,
} from '../agenthub';
import type {
  ArtifactContent,
  ChatAttachment,
  ChatSession,
  ConnectionStatus,
  CustomAgent,
  AgentSelection,
  PermissionDecision,
  SettingsState,
} from '../types';
import { ChatComposer } from './chat/ChatComposer';
import { ChatHeader } from './chat/ChatHeader';
import { ChatMessageList } from './chat/ChatMessageList';
import { useAttachmentDrafts } from './chat/hooks/useAttachmentDrafts';
import { useChatScroll } from './chat/hooks/useChatScroll';
import { useMentionInput } from './chat/hooks/useMentionInput';
import { useNowTicker } from './chat/hooks/useNowTicker';
import { useSessionTitleEditing } from './chat/hooks/useSessionTitleEditing';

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nowMs = useNowTicker();
  const connected = connectionStatus === 'connected';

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
  const singleConversationAgent = visibleConversationAgents.length === 1 ? visibleConversationAgents[0] : undefined;

  const {
    editingTitle,
    draftTitle,
    setDraftTitle,
    startTitleEditing,
    commitTitleEditing,
    cancelTitleEditing,
  } = useSessionTitleEditing({ session, onRenameSession });
  const { messagesScrollRef, handleMessagesScroll } = useChatScroll({
    session,
    messageScrollTop,
    onMessageScrollPositionChange,
  });
  const {
    attachmentDrafts,
    uploadedAttachments,
    uploading,
    hasAttachmentError,
    uploadTurnIdRef,
    handleFileInputChange,
    removeAttachment,
    clearAttachmentDrafts,
  } = useAttachmentDrafts({
    connected,
    running,
    onEnsureUploadSession,
    onUploadAttachment,
    onDeleteAttachment,
  });
  const {
    prompt,
    mentionTokens,
    mentionPickerOpen,
    setMentionPickerOpen,
    mentionActiveIndex,
    setMentionActiveIndex,
    mentionedAgentIds,
    availableMentionAgents,
    promptTextareaRef,
    promptHighlightRef,
    handlePromptKeyDown,
    handlePromptChange,
    handlePromptScroll,
    handlePromptSelect,
    addMention,
    insertEmoji,
    clearPrompt,
  } = useMentionInput({ mentionableAgents });

  const canSend = Boolean(
    connected &&
      session &&
      !session.id.startsWith('pending_') &&
      !running &&
      !uploading &&
      !hasAttachmentError &&
      (prompt.trim() || uploadedAttachments.length > 0),
  );

  function sendCurrentPrompt() {
    if (!canSend) return;
    const turnId = uploadTurnIdRef.current || undefined;
    onSendPrompt(prompt, uploadedAttachments, turnId, mentionedAgentIds);
    clearAttachmentDrafts();
    clearPrompt();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    sendCurrentPrompt();
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    handlePromptKeyDown(event, sendCurrentPrompt);
  }

  return (
    <main className="flex h-screen min-w-0 flex-1 flex-col bg-background">
      <ChatHeader
        session={session}
        settings={settings}
        connected={connected}
        running={running}
        visibleConversationAgents={visibleConversationAgents}
        activeAgents={activeAgents}
        agentCounts={agentCounts}
        singleConversationAgent={singleConversationAgent}
        editingTitle={editingTitle}
        draftTitle={draftTitle}
        rightPanelOpen={rightPanelOpen}
        onDraftTitleChange={setDraftTitle}
        onStartTitleEditing={startTitleEditing}
        onCommitTitleEditing={commitTitleEditing}
        onCancelTitleEditing={cancelTitleEditing}
        onCancelTask={onCancelTask}
        onToggleRightPanel={onToggleRightPanel}
        onSelectAgent={onSelectAgent}
      />
      <ChatMessageList
        session={session}
        settings={settings}
        customAgents={customAgents}
        debugMode={debugMode}
        nowMs={nowMs}
        scrollRef={messagesScrollRef}
        onScroll={handleMessagesScroll}
        onReadArtifact={onReadArtifact}
        onRegenerateRun={onRegenerateRun}
        onToggleMessageContextPin={onToggleMessageContextPin}
      />
      <ChatComposer
        session={session}
        settings={settings}
        debugMode={debugMode}
        connected={connected}
        running={running}
        canSend={canSend}
        prompt={prompt}
        mentionTokens={mentionTokens}
        mentionPickerOpen={mentionPickerOpen}
        mentionActiveIndex={mentionActiveIndex}
        mentionedAgentIds={mentionedAgentIds}
        availableMentionAgents={availableMentionAgents}
        attachmentDrafts={attachmentDrafts}
        pendingPermissions={pendingPermissions}
        customAgents={customAgents}
        promptTextareaRef={promptTextareaRef}
        promptHighlightRef={promptHighlightRef}
        fileInputRef={fileInputRef}
        onSubmit={submit}
        onPromptKeyDown={handleComposerKeyDown}
        onPromptChange={handlePromptChange}
        onPromptScroll={handlePromptScroll}
        onPromptSelect={handlePromptSelect}
        onMentionPickerOpenChange={setMentionPickerOpen}
        onMentionActiveIndexChange={setMentionActiveIndex}
        onAddMention={addMention}
        onInsertEmoji={insertEmoji}
        onFileInputChange={handleFileInputChange}
        onRemoveAttachment={removeAttachment}
        onPermissionDecision={onPermissionResponse}
        onSettingsChange={onSettingsChange}
        onCreateSession={onCreateSession}
      />
    </main>
  );
}
