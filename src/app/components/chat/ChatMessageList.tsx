import { MessageSquareQuote, Bot, Terminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { AGENTS } from '../../agenthub';
import { formatElapsedTime } from '../../time';
import type { ArtifactAction, ArtifactContent, ChatSession, CustomAgent, SettingsState } from '../../types';
import type { ParsedArtifact } from './Artifacts';
import { TurnDiffArtifactCard } from './Artifacts';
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
  onRegenerateRun: (params: { conversationId: string; turnId: string; runId: string }) => void;
  onToggleMessageContextPin: (params: { conversationId: string; turnId: string; runId?: string }) => void;
  onAddQuote: (quote: Omit<QuoteDraft, 'id'>) => void;
}) {
  const [quoteSelection, setQuoteSelection] = useState<QuoteSelection | null>(null);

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
                {turn.diffCard ? (
                  <TurnDiffArtifactCard
                    diffCard={turn.diffCard}
                    onOpenDiff={(path) => onArtifactAction(createDiffArtifact(path), 'diff')}
                  />
                ) : null}
              </section>
            );
          })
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

function resolveRunLabel(agentId: string, customAgents: CustomAgent[]) {
  return customAgents.find((agent) => agent.id === agentId)?.name || AGENTS.find((agent) => agent.id === agentId)?.name || agentId || 'Agent';
}

function createDiffArtifact(path: string): ParsedArtifact {
  const filename = path.split(/[?#]/)[0].split('/').filter(Boolean).pop() || path;
  return {
    id: `diff:${path}`,
    type: 'code',
    title: filename,
    path,
  };
}
