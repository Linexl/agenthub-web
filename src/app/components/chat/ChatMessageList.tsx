import { MessageSquareQuote, Bot } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { AGENTS } from '../../agenthub';
import { formatElapsedTime } from '../../time';
import type { ArtifactAction, ArtifactContent, ChatSession, CustomAgent, SettingsState } from '../../types';
import type { ParsedArtifact } from './Artifacts';
import { TurnDiffArtifactCard } from './Artifacts';
import { BaseAgentLogo } from '../BaseAgentLogo';
import { CustomAgentAvatar } from '../AgentAvatar';
import { RunBlock, UserTurnBlock } from './ChatMessageBlocks';
import type { QuoteDraft } from './types';

type QuoteSelection = {
  text: string;
  source: string;
  top: number;
  left: number;
};

export function ChatMessageList({
  session,
  settings,
  customAgents,
  debugMode,
  nowMs,
  scrollRef,
  onScroll,
  onReadArtifact,
  onArtifactAction,
  onOpenDiff,
  onRegenerateRun,
  onToggleMessageContextPin,
  onAddQuote,
}: {
  session?: ChatSession;
  settings: SettingsState;
  customAgents: CustomAgent[];
  debugMode: boolean;
  nowMs: number;
  scrollRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  onReadArtifact: (conversationId: string, path: string) => Promise<ArtifactContent>;
  onArtifactAction: (artifact: ParsedArtifact, action: ArtifactAction) => void;
  onOpenDiff: (params: { path: string; scope?: 'file' | 'all' }) => void;
  onRegenerateRun: (params: { conversationId: string; turnId: string; runId: string }) => void;
  onToggleMessageContextPin: (params: { conversationId: string; turnId: string; runId?: string }) => void;
  onAddQuote: (quote: Omit<QuoteDraft, 'id'>) => void;
}) {
  const [quoteSelection, setQuoteSelection] = useState<QuoteSelection | null>(null);
  const showNewConversationWelcome = Boolean(session && session.turns.length === 0);
  const latestDiffCard = session?.turns.reduce(
    (card, turn) => turn.diffCard || card,
    undefined as ChatSession['turns'][number]['diffCard'],
  );

  useEffect(() => {
    function updateQuoteSelection() {
      const selection = window.getSelection();
      const text = selection?.toString().trim() || '';
      if (!selection || !text || selection.rangeCount === 0) {
        setQuoteSelection(null);
        return;
      }

      const range = selection.getRangeAt(0);
      const commonAncestor =
        range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
          ? range.commonAncestorContainer
          : range.commonAncestorContainer.parentElement;
      const bubble = commonAncestor instanceof Element
        ? commonAncestor.closest<HTMLElement>('[data-quotable-message="true"]')
        : null;
      if (!bubble || !scrollRef.current?.contains(bubble)) {
        setQuoteSelection(null);
        return;
      }

      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setQuoteSelection(null);
        return;
      }

      setQuoteSelection({
        text: normalizeQuoteText(text),
        source: bubble.dataset.quoteSource || '消息',
        top: rect.top - 40,
        left: rect.left + rect.width / 2,
      });
    }

    function clearOnPointerDown(event: PointerEvent) {
      const target = event.target as Element | null;
      if (target?.closest('[data-quote-selection-action="true"]')) return;
      window.setTimeout(updateQuoteSelection, 0);
    }

    document.addEventListener('mouseup', updateQuoteSelection);
    document.addEventListener('keyup', updateQuoteSelection);
    document.addEventListener('pointerdown', clearOnPointerDown);
    return () => {
      document.removeEventListener('mouseup', updateQuoteSelection);
      document.removeEventListener('keyup', updateQuoteSelection);
      document.removeEventListener('pointerdown', clearOnPointerDown);
    };
  }, [scrollRef]);

  function addSelectedQuote() {
    if (!quoteSelection) return;
    onAddQuote({ source: quoteSelection.source, text: quoteSelection.text });
    setQuoteSelection(null);
    window.getSelection()?.removeAllRanges();
  }

  return (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      className="chat-scrollbar min-h-0 flex-1 overflow-auto [scrollbar-gutter:stable]"
    >
      <div
        className={
          showNewConversationWelcome
            ? 'mx-auto flex h-full max-w-5xl items-center px-4 py-3 sm:px-6'
            : 'mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6'
        }
      >
        {!session ? (
          <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            请先创建会话，以启动本地 AgentHub 工作区。
          </div>
        ) : showNewConversationWelcome ? (
          <NewConversationWelcome customAgents={customAgents} />
        ) : (
          <>
            {session.turns.map((turn) => {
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
                      messageLabel={turn.kind === 'user' ? '我' : turn.kind === 'orchestrator' ? 'Orchestrator' : '系统'}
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
                            <span className="text-xs leading-none text-muted-foreground">
                              工作中 · {formatElapsedTime(turn.createdAt, nowMs)}
                            </span>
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
                          settings={settings}
                          orchestratorAvatar={settings.orchestrator}
                          onReadArtifact={onReadArtifact}
                          onArtifactAction={onArtifactAction}
                          turnId={turn.id}
                          onRegenerate={() => onRegenerateRun({ conversationId: session.id, turnId: turn.id, runId: run.runId })}
                          onToggleContextPin={onToggleMessageContextPin}
                          messageLabel={resolveRunLabel(run.agent, customAgents)}
                        />
                      ))
                    )}
                  </div>
                </section>
              );
            })}
            {latestDiffCard ? (
              <section className="px-11">
                <TurnDiffArtifactCard
                  diffCard={latestDiffCard}
                  onOpenDiff={(path, scope) => onOpenDiff({ path, scope })}
                />
              </section>
            ) : null}
          </>
        )}
      </div>
      {quoteSelection ? (
        <button
          type="button"
          data-quote-selection-action="true"
          onClick={addSelectedQuote}
          className="fixed z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-border bg-popover px-3 py-1.5 text-xs font-medium text-popover-foreground shadow-lg transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ top: quoteSelection.top, left: quoteSelection.left }}
        >
          <MessageSquareQuote className="h-3.5 w-3.5" />
          在对话中引用
        </button>
      ) : null}
    </div>
  );
}

function normalizeQuoteText(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}

function NewConversationWelcome({ customAgents }: { customAgents: CustomAgent[] }) {
  const baseAgents = AGENTS.filter((agent) => !agent.isOrchestrator);
  const availableAgentCount = baseAgents.length + customAgents.length;

  return (
    <div className="flex w-full items-center justify-center">
      <section className="w-full text-center">
        <h1 className="mx-auto max-w-3xl text-2xl font-semibold leading-tight text-foreground sm:text-3xl">
          在 AgentHub 中与 {availableAgentCount} 种智能体进行协作
        </h1>
        <p className="mx-auto mt-3 max-w-none text-xs leading-5 text-muted-foreground xl:whitespace-nowrap">
          选择合适的 Agent 处理代码、文档、研究和自动化任务，也可以在输入框中使用 @ 同时邀请多个 Agent 进入同一轮协作。
        </p>

        <div className="mt-6 grid grid-cols-1 gap-3 text-left sm:grid-cols-2 lg:grid-cols-4">
          {baseAgents.map((agent) => (
            <div
              key={agent.id}
              className="flex min-h-[7.25rem] flex-col rounded-xl border border-border bg-card p-4 shadow-sm transition-colors hover:border-blue-200 hover:bg-accent/50"
            >
              <div className="flex items-center gap-3">
                <BaseAgentLogo agentId={agent.id} className="h-10 w-10 rounded-xl" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-card-foreground">{agent.name}</div>
                  <div className="truncate text-xs text-muted-foreground">{agent.runtime || agent.provider || 'Agent runtime'}</div>
                </div>
              </div>
              <p className="mt-3 line-clamp-3 text-xs leading-5 text-muted-foreground">{agent.description}</p>
            </div>
          ))}
          {customAgents.map((agent) => (
            <div
              key={agent.id}
              className="flex min-h-[7.25rem] flex-col rounded-xl border border-border bg-card p-4 shadow-sm transition-colors hover:border-blue-200 hover:bg-accent/50"
            >
              <div className="flex items-center gap-3">
                <CustomAgentAvatar agent={agent} className="h-10 w-10 rounded-xl" iconClassName="h-5 w-5 text-white" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-card-foreground">{agent.name}</div>
                  <div className="truncate text-xs text-muted-foreground">自定义 Agent</div>
                </div>
              </div>
              <p className="mt-3 line-clamp-3 text-xs leading-5 text-muted-foreground">{agent.description || '基于基础 Agent 扩展的专用协作智能体。'}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function resolveRunLabel(agentId: string, customAgents: CustomAgent[]) {
  return customAgents.find((agent) => agent.id === agentId)?.name || AGENTS.find((agent) => agent.id === agentId)?.name || agentId || 'Agent';
}
