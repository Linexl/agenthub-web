import { Bot, Terminal } from 'lucide-react';
import type { RefObject } from 'react';
import type { ArtifactContent, ChatSession, CustomAgent, SettingsState } from '../../types';
import { RunBlock, UserTurnBlock } from './ChatMessageBlocks';

export function ChatMessageList({
  session,
  settings,
  customAgents,
  debugMode,
  nowMs,
  scrollRef,
  onScroll,
  onReadArtifact,
  onRegenerateRun,
  onToggleMessageContextPin,
}: {
  session?: ChatSession;
  settings: SettingsState;
  customAgents: CustomAgent[];
  debugMode: boolean;
  nowMs: number;
  scrollRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  onReadArtifact: (conversationId: string, path: string) => Promise<ArtifactContent>;
  onRegenerateRun: (params: { conversationId: string; turnId: string; runId: string }) => void;
  onToggleMessageContextPin: (params: { conversationId: string; turnId: string; runId?: string }) => void;
}) {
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
  );
}
