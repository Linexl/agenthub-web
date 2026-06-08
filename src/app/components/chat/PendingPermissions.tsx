import type { CustomAgent, PermissionDecision } from '../../types';
import { PermissionCard, resolveRunAgentIdentity } from './ChatMessageBlocks';
import type { PendingPermissionItem } from './types';

export function PendingPermissions({
  items,
  customAgents,
  conversationId,
  onDecision,
}: {
  items: PendingPermissionItem[];
  customAgents: CustomAgent[];
  conversationId: string;
  onDecision: (params: {
    conversationId: string;
    turnId: string;
    runId: string;
    requestId: string;
    decision: PermissionDecision;
  }) => void;
}) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-3 border-b border-border bg-amber-50/60 p-3">
      {items.map(({ turn, run, permission }) => (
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
            onDecision({
              conversationId,
              turnId: turn.id,
              runId: run.runId,
              requestId: permission.request.requestId,
              decision,
            })
          }
        />
      ))}
    </div>
  );
}
