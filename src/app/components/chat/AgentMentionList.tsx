import { useEffect, useRef } from 'react';
import type { MentionableAgent } from '../../types';
import { BaseAgentLogo } from '../BaseAgentLogo';
import { CustomAgentAvatar } from '../AgentAvatar';

export function AgentMentionList({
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
