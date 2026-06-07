import { FormEvent, KeyboardEvent, useEffect, useMemo, useState } from 'react';
import {
  AtSign,
  Bot,
  ChevronDown,
  ChevronRight,
  Code,
  Loader2,
  Paperclip,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Smile,
  Square,
  Terminal,
} from 'lucide-react';
import { eventLabel, eventText } from '../agenthub';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { RightPanelToggle } from './RightPanelToggle';
import type {
  AgentRunView,
  ChatSession,
  ConnectionStatus,
  PermissionDecision,
  PermissionReview,
  SettingsState,
} from '../types';

type ChatAreaProps = {
  session?: ChatSession;
  settings: SettingsState;
  connectionStatus: ConnectionStatus;
  connectionError: string;
  onSendPrompt: (prompt: string) => void;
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
  debugMode: boolean;
  rightPanelOpen: boolean;
  onToggleRightPanel: () => void;
};

function formatTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function statusLine(status: AgentRunView['status']) {
  if (status === 'running') return '运行中';
  if (status === 'error') return '失败';
  if (status === 'cancelled') return '已取消';
  return '已完成';
}

function displayEventLabel(event: AgentRunView['events'][number]) {
  if (event.type === 'stderr') return '标准错误';
  if (event.type === 'error') return '错误';
  if (event.type === 'done') return '完成';
  if (event.type === 'cancelled') return '已取消';
  if (event.type === 'permission.requested') return '权限请求';
  if (event.type === 'permission.resolved') return '权限结果';
  return eventLabel(event);
}

function riskLabel(risk: PermissionReview['request']['risk']) {
  if (risk === 'high') return '高风险';
  if (risk === 'low') return '低风险';
  return '中风险';
}

function permissionStatusLabel(status: PermissionReview['status']) {
  if (status === 'approved') return '已允许';
  if (status === 'denied') return '已拒绝';
  return '等待审批';
}

function secondsUntil(iso?: string) {
  if (!iso) return null;
  const expiresAt = new Date(iso).getTime();
  if (Number.isNaN(expiresAt)) return null;
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
}

function PermissionCard({
  titlePrefix,
  permission,
  disabled,
  onDecision,
}: {
  titlePrefix?: string;
  permission: PermissionReview;
  disabled: boolean;
  onDecision: (decision: PermissionDecision) => void;
}) {
  const pending = permission.status === 'pending';
  const [remainingSeconds, setRemainingSeconds] = useState(() => secondsUntil(permission.request.expiresAt));

  useEffect(() => {
    if (!pending || !permission.request.expiresAt) {
      setRemainingSeconds(secondsUntil(permission.request.expiresAt));
      return;
    }

    const updateRemaining = () => setRemainingSeconds(secondsUntil(permission.request.expiresAt));
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [pending, permission.request.expiresAt]);

  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div className="min-w-0">
            <div className="text-sm font-semibold">
              {titlePrefix ? `${titlePrefix}：` : ''}
              {permission.request.title}
            </div>
            {permission.request.description ? (
              <div className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-amber-900">
                {permission.request.description}
              </div>
            ) : null}
          </div>
        </div>
        <span className="shrink-0 rounded-md bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800">
          {permissionStatusLabel(permission.status)}
        </span>
      </div>

      <div className="grid gap-2 text-xs sm:grid-cols-2">
        <div>
          <span className="font-medium">风险：</span>
          {riskLabel(permission.request.risk)}
        </div>
        {permission.request.toolName ? (
          <div>
            <span className="font-medium">工具：</span>
            {permission.request.toolName}
          </div>
        ) : null}
        {permission.request.path ? (
          <div className="break-all sm:col-span-2">
            <span className="font-medium">路径：</span>
            {permission.request.path}
          </div>
        ) : null}
        {permission.request.command ? (
          <div className="break-all sm:col-span-2">
            <span className="font-medium">命令：</span>
            <code className="rounded bg-amber-100 px-1">{permission.request.command}</code>
          </div>
        ) : null}
      </div>

      {permission.resolution?.message ? (
        <div className="mt-2 text-xs text-amber-800">{permission.resolution.message}</div>
      ) : null}
      {pending && remainingSeconds !== null ? (
        <div className="mt-2 text-xs font-medium text-amber-800">
          任务已结束，等待用户操作或 {remainingSeconds} 秒后默认拒绝。
        </div>
      ) : null}

      {pending ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onDecision('approve')}
            className="rounded-lg bg-blue-500 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            允许
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onDecision('deny')}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-950 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            拒绝
          </button>
        </div>
      ) : null}
    </div>
  );
}

function RunBlock({
  run,
  debugMode,
}: {
  run: AgentRunView;
  debugMode: boolean;
}) {
  const hasThought = Boolean(run.thoughtContent.trim());
  const hasContent = Boolean(run.content.trim());
  const shouldAutoExpandThought = run.status === 'running' && hasThought && !hasContent;
  const [thoughtCollapsed, setThoughtCollapsed] = useState(!shouldAutoExpandThought);
  const importantEvents = run.events.filter((event) => {
    return (
      event.type === 'stderr' ||
      event.type === 'error' ||
      event.type === 'done' ||
      event.type === 'cancelled' ||
      event.type === 'permission.resolved'
    );
  });
  const errorEvent = importantEvents.find((event) => event.type === 'error');
  const errorText = errorEvent ? eventText(errorEvent) : '';
  const displayContent =
    run.content || errorText || (run.status === 'running' ? '等待 Agent 输出...' : '没有文本输出。');

  useEffect(() => {
    setThoughtCollapsed(!shouldAutoExpandThought);
  }, [shouldAutoExpandThought]);

  return (
    <div className="flex gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500">
        <Code className="h-4 w-4 text-white" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex items-center gap-2">
          <span className="text-sm font-medium">{run.agent}</span>
          <span className="text-xs text-muted-foreground">{statusLine(run.status)}</span>
        </div>
        <div className="overflow-hidden rounded-2xl rounded-tl-md border border-border bg-card">

      {hasThought ? (
        <div className="border-b border-border bg-amber-50 text-amber-950">
          <button
            type="button"
            onClick={() => setThoughtCollapsed((current) => !current)}
            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs font-medium"
          >
            <span className="flex items-center gap-2">
              {thoughtCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              思考过程
            </span>
            <span className="text-amber-700">{thoughtCollapsed ? '已折叠' : '已展开'}</span>
          </button>
          {!thoughtCollapsed ? (
            <div className="max-h-64 overflow-auto whitespace-pre-wrap border-t border-amber-200 px-3 py-2 text-xs leading-relaxed">
              {run.thoughtContent}
            </div>
          ) : null}
        </div>
      ) : null}

          <div className="whitespace-pre-wrap px-4 py-3 text-sm leading-relaxed">{displayContent}</div>

          {debugMode && importantEvents.length > 0 ? (
            <div className="space-y-1 border-t border-border bg-muted px-3 py-2">
              {importantEvents.map((event, index) => (
                <div key={`${run.runId}-${index}`} className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{displayEventLabel(event)}</span>
                  {eventText(event) ? <span>: {eventText(event)}</span> : null}
                  {event.type === 'done' ? <span>: 退出码 {String(event.exitCode ?? 0)}</span> : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ChatArea({
  session,
  settings,
  connectionStatus,
  connectionError: _connectionError,
  onSendPrompt,
  onCancelTask,
  onPermissionResponse,
  onSettingsChange,
  onCreateSession,
  debugMode,
  rightPanelOpen,
  onToggleRightPanel,
}: ChatAreaProps) {
  const [prompt, setPrompt] = useState('');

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
  const connected = connectionStatus === 'connected';
  const canSend = Boolean(
    connected && session && !session.id.startsWith('pending_') && !running && prompt.trim(),
  );

  function sendCurrentPrompt() {
    if (!canSend) return;
    onSendPrompt(prompt);
    setPrompt('');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    sendCurrentPrompt();
  }

  function handlePromptKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    sendCurrentPrompt();
  }

  function respondToPermission(params: {
    conversationId: string;
    turnId: string;
    runId: string;
    requestId: string;
    decision: PermissionDecision;
  }) {
    onPermissionResponse({
      ...params,
    });
  }

  return (
    <main className="flex h-screen min-w-0 flex-1 flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-border px-6">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold">{session?.title || '未选择会话'}</h2>
          <div className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              <div className={`h-2 w-2 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`} />
              <span>{settings.selectedAgents.length} agents active</span>
            </div>
            <span>·</span>
            <span>{session ? `Created ${formatTime(session.createdAt)}` : 'No session selected'}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {running ? (
            <button
              onClick={onCancelTask}
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm transition-colors hover:bg-accent"
            >
              <Square className="h-4 w-4" />
              取消
            </button>
          ) : null}
          <RightPanelToggle open={rightPanelOpen} onToggle={onToggleRightPanel} />
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-4xl space-y-6 px-6 py-6">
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
            session.turns.map((turn) => (
              <section key={turn.id} className="space-y-3">
                <div className="flex justify-end gap-3">
                  <div className="max-w-[70%]">
                    <div className="rounded-2xl rounded-tr-md bg-blue-500 px-4 py-3 text-sm leading-relaxed text-white">
                      <div className="whitespace-pre-wrap">{turn.userMessage}</div>
                    </div>
                    <div className="mt-1 flex items-center justify-end gap-2 px-1">
                      <span className="text-xs text-muted-foreground">{formatTime(turn.createdAt)}</span>
                    </div>
                  </div>
                  <div className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-br from-purple-400 to-pink-400" />
                </div>
                <div className="space-y-3">
                  {turn.runs.length === 0 ? (
                    <div className="flex gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-500">
                        <Bot className="h-4 w-4 text-white" />
                      </div>
                      <div className="flex-1">
                        <div className="mb-2 flex items-center gap-2">
                          <span className="text-sm font-medium">AgentHub</span>
                          <span className="text-xs text-muted-foreground">waiting...</span>
                        </div>
                        <div className="w-fit rounded-2xl rounded-tl-md border border-border bg-card px-4 py-3">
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
                        debugMode={debugMode}
                      />
                    ))
                  )}
                </div>
              </section>
            ))
          )}
        </div>
      </div>

      <form onSubmit={submit} className="shrink-0 border-t border-border p-4">
        <div className="mx-auto max-w-4xl rounded-xl border border-border bg-card">
          {session && pendingPermissions.length > 0 ? (
            <div className="space-y-3 border-b border-border bg-amber-50/60 p-3">
              {pendingPermissions.map(({ turn, run, permission }) => (
                <PermissionCard
                  key={permission.request.requestId}
                  titlePrefix={run.agent}
                  permission={permission}
                  disabled={false}
                  onDecision={(decision) =>
                    respondToPermission({
                      conversationId: session.id,
                      turnId: turn.id,
                      runId: run.runId,
                      requestId: permission.request.requestId,
                      decision,
                    })
                  }
                />
              ))}
            </div>
          ) : null}
          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={handlePromptKeyDown}
            placeholder={session ? 'Message AgentHub... Use @ to mention agents' : '请先创建会话。'}
            className="min-h-[96px] w-full resize-none bg-transparent px-4 py-3 text-sm outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2">
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <button type="button" className="rounded-lg p-2 transition-colors hover:bg-accent" title="附件">
                  <Paperclip className="h-4 w-4" />
                </button>
                <button type="button" className="rounded-lg p-2 transition-colors hover:bg-accent" title="提及 Agent">
                  <AtSign className="h-4 w-4" />
                </button>
                <button type="button" className="rounded-lg p-2 transition-colors hover:bg-accent" title="表情">
                  <Smile className="h-4 w-4" />
                </button>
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
      </form>
    </main>
  );
}
