import { ChangeEvent, FormEvent, KeyboardEvent, RefObject, SyntheticEvent } from 'react';
import {
  AtSign,
  Loader2,
  MessageSquareQuote,
  Paperclip,
  Send,
  ShieldCheck,
  ShieldX,
  Smile,
  Sparkles,
  X,
} from 'lucide-react';
import type { ChatSession, MentionableAgent, PermissionDecision, SettingsState } from '../../types';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '../ui/hover-card';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Switch } from '../ui/switch';
import { AgentMentionList } from './AgentMentionList';
import { AttachmentDraftCard } from './AttachmentDraftCard';
import { EMOJI_OPTIONS } from './constants';
import { MentionHighlight } from './MentionHighlight';
import { PendingPermissions } from './PendingPermissions';
import type { AttachmentDraft, MentionToken, PendingPermissionItem, QuoteDraft } from './types';

export function ChatComposer({
  session,
  settings,
  debugMode,
  connected,
  running,
  canSend,
  prompt,
  mentionTokens,
  mentionPickerOpen,
  mentionActiveIndex,
  mentionedAgentIds,
  availableMentionAgents,
  attachmentDrafts,
  quoteDrafts,
  pendingPermissions,
  customAgents,
  promptTextareaRef,
  promptHighlightRef,
  fileInputRef,
  onSubmit,
  onPromptKeyDown,
  onPromptChange,
  onPromptScroll,
  onPromptSelect,
  onMentionPickerOpenChange,
  onMentionActiveIndexChange,
  onAddMention,
  onInsertEmoji,
  onFileInputChange,
  onRemoveAttachment,
  onRemoveQuote,
  onClearQuotes,
  onPermissionDecision,
  onSettingsChange,
  onCreateSession,
}: {
  session?: ChatSession;
  settings: SettingsState;
  debugMode: boolean;
  connected: boolean;
  running: boolean;
  canSend: boolean;
  prompt: string;
  mentionTokens: MentionToken[];
  mentionPickerOpen: boolean;
  mentionActiveIndex: number;
  mentionedAgentIds: string[];
  availableMentionAgents: MentionableAgent[];
  attachmentDrafts: AttachmentDraft[];
  quoteDrafts: QuoteDraft[];
  pendingPermissions: PendingPermissionItem[];
  customAgents: Parameters<typeof PendingPermissions>[0]['customAgents'];
  promptTextareaRef: RefObject<HTMLTextAreaElement | null>;
  promptHighlightRef: RefObject<HTMLDivElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onSubmit: (event: FormEvent) => void;
  onPromptKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPromptChange: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  onPromptScroll: () => void;
  onPromptSelect: (event: SyntheticEvent<HTMLTextAreaElement>) => void;
  onMentionPickerOpenChange: (open: boolean) => void;
  onMentionActiveIndexChange: (index: number) => void;
  onAddMention: (agent: MentionableAgent) => void;
  onInsertEmoji: (emoji: string) => void;
  onFileInputChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemoveAttachment: (draft: AttachmentDraft) => void;
  onRemoveQuote: (quoteId: string) => void;
  onClearQuotes: () => void;
  onPermissionDecision: (params: {
    conversationId: string;
    turnId: string;
    runId: string;
    requestId: string;
    decision: PermissionDecision;
  }) => void;
  onSettingsChange: (patch: Partial<SettingsState>) => void;
  onCreateSession: () => void;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="shrink-0 overflow-y-auto border-t border-border [scrollbar-gutter:stable]"
    >
      <div className="mx-auto max-w-4xl px-4 py-4 sm:px-6">
        <div className="mx-11 rounded-xl border border-border bg-card">
          {session ? (
            <PendingPermissions
              items={pendingPermissions}
              customAgents={customAgents}
              conversationId={session.id}
              onDecision={onPermissionDecision}
            />
          ) : null}
          {quoteDrafts.length > 0 || attachmentDrafts.length > 0 ? (
            <div className="border-b border-border px-3 py-3">
              <div className="grid gap-2">
                {quoteDrafts.length > 0 ? (
                  <QuoteDraftCard
                    quotes={quoteDrafts}
                    onRemoveQuote={onRemoveQuote}
                    onClearQuotes={onClearQuotes}
                  />
                ) : null}
                {attachmentDrafts.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {attachmentDrafts.map((draft) => (
                      <AttachmentDraftCard
                        key={draft.localId}
                        draft={draft}
                        onRemove={() => onRemoveAttachment(draft)}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
          <div className="relative min-h-[96px]">
            <MentionHighlight ref={promptHighlightRef} prompt={prompt} tokens={mentionTokens} />
            <textarea
              ref={promptTextareaRef}
              value={prompt}
              onChange={onPromptChange}
              onKeyDown={onPromptKeyDown}
              onScroll={onPromptScroll}
              onSelect={onPromptSelect}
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
                  onChange={onFileInputChange}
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
                <Popover open={mentionPickerOpen} onOpenChange={onMentionPickerOpenChange}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="rounded-lg p-2 transition-colors hover:bg-accent"
                      title="提及 Agent"
                      onClick={() => onMentionPickerOpenChange(true)}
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
                      onActiveIndexChange={onMentionActiveIndexChange}
                      onSelect={onAddMention}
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
                          onClick={() => onInsertEmoji(emoji)}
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
  );
}

function QuoteDraftCard({
  quotes,
  onRemoveQuote,
  onClearQuotes,
}: {
  quotes: QuoteDraft[];
  onRemoveQuote: (quoteId: string) => void;
  onClearQuotes: () => void;
}) {
  const firstQuote = quotes[0];
  const summary = firstQuote ? truncateText(firstQuote.text, 86) : '';

  return (
    <HoverCard openDelay={150} closeDelay={120}>
      <div className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-background p-2">
        <HoverCardTrigger asChild>
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="预览引用"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-border bg-muted">
              <MessageSquareQuote className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-sm font-medium">引用段落</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {quotes.length}
                </span>
              </div>
              <div className="mt-0.5 truncate text-xs text-muted-foreground">{summary}</div>
            </div>
          </button>
        </HoverCardTrigger>
        <button
          type="button"
          onClick={onClearQuotes}
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          title="清除引用"
          aria-label="清除引用"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <HoverCardContent align="start" side="top" sideOffset={10} className="w-80 p-2">
        <div className="max-h-72 space-y-2 overflow-auto pr-1">
          {quotes.map((quote, index) => (
            <div key={quote.id} className="rounded-lg border border-border bg-background p-2">
              <div className="mb-1 flex items-center justify-between gap-2">
                <div className="min-w-0 truncate text-xs font-medium text-foreground">
                  引用 {index + 1} · {quote.source}
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveQuote(quote.id)}
                  className="shrink-0 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                  title="移除该引用"
                  aria-label="移除该引用"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                {quote.text}
              </div>
            </div>
          ))}
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}

function truncateText(text: string, maxLength: number) {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trimEnd()}...`;
}
