import { eventLabel, eventText } from '../../agenthub';
import type { ChatSession, ProxyEvent } from '../../types';

type EventEntry = {
  event: ProxyEvent;
  turnId: string;
  runId: string;
  agent: string;
  index: number;
};

export function EventsTab({ session }: { session?: ChatSession }) {
  const events = collectSessionEvents(session);

  if (!session) return <Empty text="请先创建或选择会话" />;
  if (events.length === 0) return <Empty text="暂无后端事件" />;

  return (
    <div className="chat-scrollbar h-full overflow-auto p-3">
      <div className="space-y-2">
        {events.map((entry) => (
          <EventBlock key={`${entry.turnId}:${entry.runId}:${entry.index}`} entry={entry} />
        ))}
      </div>
    </div>
  );
}

function EventBlock({ entry }: { entry: EventEntry }) {
  const text = eventText(entry.event);

  return (
    <div className="rounded-lg border border-border bg-background p-2.5">
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-medium text-muted-foreground">
          {entry.index + 1}
        </span>
        <span className="min-w-0 flex-1 truncate font-medium text-foreground">{eventLabel(entry.event)}</span>
        <span className="shrink-0 truncate text-muted-foreground">{entry.agent}</span>
      </div>
      <div className="mt-1 flex min-w-0 gap-2 text-[11px] text-muted-foreground">
        <span className="min-w-0 truncate">turn: {entry.turnId}</span>
        <span className="min-w-0 truncate">run: {entry.runId}</span>
      </div>
      {text ? <div className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed">{text}</div> : null}
      <pre className="mt-2 max-h-56 overflow-auto rounded bg-muted p-2 text-[11px] leading-relaxed text-muted-foreground">
        {JSON.stringify(entry.event, null, 2)}
      </pre>
    </div>
  );
}

function collectSessionEvents(session?: ChatSession): EventEntry[] {
  if (!session) return [];
  return session.turns.flatMap((turn) =>
    turn.runs.flatMap((run) =>
      run.events.map((event, index) => ({
        event,
        turnId: turn.id,
        runId: run.runId,
        agent: run.agent,
        index,
      })),
    ),
  );
}

function Empty({ text }: { text: string }) {
  return <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">{text}</div>;
}
