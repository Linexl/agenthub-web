import type { ReactNode } from 'react';
import { Bot } from 'lucide-react';
import type { ConversationAgentSummary } from '../../agenthub';
import { ORCHESTRATOR_AGENT_ID } from '../../agenthub';
import type { AgentSelection, SettingsState } from '../../types';
import { BaseAgentLogo } from '../BaseAgentLogo';
import { CustomAgentAvatar } from '../AgentAvatar';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '../ui/hover-card';

export function AgentListHoverCard({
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

export function AgentListAvatar({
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

export function selectionForConversationAgent(agent: ConversationAgentSummary): AgentSelection {
  if (agent.id === ORCHESTRATOR_AGENT_ID) return { type: 'orchestrator' };
  return agent.customAgent
    ? { type: 'custom', id: agent.id }
    : { type: 'base', id: agent.baseAgentId || agent.id };
}
