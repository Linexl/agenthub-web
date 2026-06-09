import { CheckCircle2, CircleStop, Loader2 } from 'lucide-react';
import { formatConversationTime } from '../../time';
import type { ConversationAgentSummary } from '../../agenthub';
import type { AgentSelection, ChatSession, SettingsState } from '../../types';
import { RightPanelToggle } from '../RightPanelToggle';
import { AgentListAvatar, AgentListHoverCard, selectionForConversationAgent } from './AgentList';

export function ChatHeader({
  session,
  settings,
  connected,
  running,
  visibleConversationAgents,
  activeAgents,
  agentCounts,
  singleConversationAgent,
  editingTitle,
  draftTitle,
  rightPanelOpen,
  onDraftTitleChange,
  onStartTitleEditing,
  onCommitTitleEditing,
  onCancelTitleEditing,
  onCancelTask,
  onToggleRightPanel,
  onSelectAgent,
}: {
  session?: ChatSession;
  settings: SettingsState;
  connected: boolean;
  running: boolean;
  visibleConversationAgents: ConversationAgentSummary[];
  activeAgents: ConversationAgentSummary[];
  agentCounts: { total: number; active: number };
  singleConversationAgent?: ConversationAgentSummary;
  editingTitle: boolean;
  draftTitle: string;
  rightPanelOpen: boolean;
  onDraftTitleChange: (title: string) => void;
  onStartTitleEditing: () => void;
  onCommitTitleEditing: () => void;
  onCancelTitleEditing: () => void;
  onCancelTask: () => void;
  onToggleRightPanel: () => void;
  onSelectAgent: (selection: AgentSelection) => void;
}) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-border px-6">
      <div className="min-w-0">
        <div className="flex h-6 max-w-full items-center">
          {editingTitle ? (
            <input
              value={draftTitle}
              onChange={(event) => onDraftTitleChange(event.target.value)}
              onBlur={onCommitTitleEditing}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  onCommitTitleEditing();
                }
                if (event.key === 'Escape') {
                  event.preventDefault();
                  onCancelTitleEditing();
                }
              }}
              autoFocus
              className="h-6 max-w-full rounded-md border border-border bg-background px-1.5 py-0 text-base font-semibold leading-6 outline-none focus:ring-2 focus:ring-ring"
            />
          ) : (
            <button
              type="button"
              onClick={onStartTitleEditing}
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
                className="inline-flex h-6 max-w-48 items-center gap-1.5 rounded px-1 py-0.5 text-left text-sm font-normal leading-none text-muted-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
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
            type="button"
            onClick={onCancelTask}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 text-sm font-medium text-red-700 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
            aria-label="取消当前任务"
          >
            <CircleStop className="h-4 w-4" />
            取消
          </button>
        ) : null}
        <RightPanelToggle open={rightPanelOpen} onToggle={onToggleRightPanel} />
      </div>
    </header>
  );
}
