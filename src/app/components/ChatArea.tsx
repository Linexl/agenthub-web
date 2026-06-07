import { FormEvent, KeyboardEvent, ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Check,
  Copy,
  Loader2,
  Paperclip,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Smile,
  Sparkles,
  Square,
  Terminal,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import { AGENTS, eventLabel, eventText } from '../agenthub';
import { formatConversationTime, formatElapsedTime } from '../time';
import { BaseAgentLogo } from './BaseAgentLogo';
import { CustomAgentAvatar } from './AgentAvatar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { Switch } from './ui/switch';
import { RightPanelToggle } from './RightPanelToggle';
import type {
  AgentRunView,
  AgentPromptSnapshot,
  BackendPromptDebug,
  ChatSession,
  ConnectionStatus,
  CustomAgent,
  AgentSelection,
  LocalTurn,
  PermissionDecision,
  PermissionReview,
  SettingsState,
} from '../types';

type ChatAreaProps = {
  session?: ChatSession;
  settings: SettingsState;
  customAgents: CustomAgent[];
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
  onSelectAgent: (selection: AgentSelection) => void;
  debugMode: boolean;
  rightPanelOpen: boolean;
  onToggleRightPanel: () => void;
};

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

type RunAgentIdentity = {
  name: string;
  baseAgentId?: string;
  customAgent?: CustomAgent;
};

function resolveRunAgentIdentity({
  agent,
  backendPrompt,
  customAgents,
}: {
  agent: string;
  backendPrompt?: BackendPromptDebug;
  customAgents: CustomAgent[];
}): RunAgentIdentity {
  const snapshot = findRunAgentSnapshot(agent, backendPrompt?.agentSnapshots);
  const snapshotCustomAgent = snapshot
    ? customAgents.find((customAgent) => customAgent.id === snapshot.agentId)
    : undefined;
  if (snapshot) {
    return {
      name: snapshotCustomAgent?.name || snapshot.name,
      baseAgentId: snapshot.baseAgentId,
      customAgent: snapshotCustomAgent,
    };
  }

  const customAgent = customAgents.find((item) => item.id === agent);
  if (customAgent) {
    return {
      name: customAgent.name,
      baseAgentId: customAgent.baseAgentId,
      customAgent,
    };
  }

  const baseAgent = AGENTS.find((item) => item.id === agent);
  return {
    name: baseAgent?.name || agent,
    baseAgentId: baseAgent?.id,
  };
}

function findRunAgentSnapshot(agent: string, snapshots?: AgentPromptSnapshot[]) {
  if (!snapshots?.length) return undefined;
  return (
    snapshots.find((snapshot) => snapshot.agentId === agent) ||
    snapshots.find((snapshot) => snapshot.baseAgentId === agent)
  );
}

function RunAgentAvatar({ identity }: { identity: RunAgentIdentity }) {
  if (identity.customAgent) {
    return <CustomAgentAvatar agent={identity.customAgent} />;
  }

  if (identity.baseAgentId) {
    return <BaseAgentLogo agentId={identity.baseAgentId} />;
  }

  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-500">
      <Bot className="h-4 w-4 text-white" />
    </div>
  );
}

function countConversationAgents(session?: ChatSession) {
  if (!session) return { total: 0, active: 0 };

  const agentIds = new Set<string>();
  const activeAgentIds = new Set<string>();
  for (const turn of session.turns) {
    for (const run of turn.runs) {
      const agentId = findRunAgentSnapshot(run.agent, turn.backendPrompt?.agentSnapshots)?.agentId || run.agent;
      agentIds.add(agentId);
      if (run.status === 'running') activeAgentIds.add(agentId);
    }
  }

  if (agentIds.size === 0) {
    for (const agent of session.agents) agentIds.add(agent.agent);
  }

  return {
    total: agentIds.size,
    active: activeAgentIds.size,
  };
}

function selectionFromRunAgentIdentity(identity: RunAgentIdentity): AgentSelection | undefined {
  if (identity.customAgent) return { type: 'custom', id: identity.customAgent.id };
  if (identity.baseAgentId) return { type: 'base', id: identity.baseAgentId };
  return undefined;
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
  backendPrompt,
  customAgents,
  debugMode,
  onSelectAgent,
}: {
  run: AgentRunView;
  backendPrompt?: BackendPromptDebug;
  customAgents: CustomAgent[];
  debugMode: boolean;
  onSelectAgent: (selection: AgentSelection) => void;
}) {
  const hasThought = Boolean(run.thoughtContent.trim());
  const hasContent = Boolean(run.content.trim());
  const shouldAutoExpandThought = run.status === 'running' && hasThought && !hasContent;
  const [thoughtCollapsed, setThoughtCollapsed] = useState(!shouldAutoExpandThought);
  const [nowMs, setNowMs] = useState(() => Date.now());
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
  const identity = resolveRunAgentIdentity({ agent: run.agent, backendPrompt, customAgents });

  useEffect(() => {
    setThoughtCollapsed(!shouldAutoExpandThought);
  }, [shouldAutoExpandThought]);

  useEffect(() => {
    if (run.status !== 'running') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [run.status]);

  const runMeta = run.status === 'running'
    ? formatElapsedTime(run.createdAt, nowMs)
    : `${statusLine(run.status)} · ${formatConversationTime(run.updatedAt)}`;
  const agentSelection = selectionFromRunAgentIdentity(identity);

  return (
    <div className="relative">
      <button
        type="button"
        disabled={!agentSelection}
        onClick={() => {
          if (agentSelection) onSelectAgent(agentSelection);
        }}
        className="absolute -left-11 top-0 h-8 w-8 rounded-lg outline-none ring-offset-background transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-default disabled:hover:opacity-100"
        aria-label={`${identity.name} 详情`}
        title={`${identity.name} 详情`}
      >
        <RunAgentAvatar identity={identity} />
      </button>
      <div className="min-w-0 w-fit max-w-full">
        <div className="mb-2 flex items-center gap-2">
          <span className="text-sm font-medium">{identity.name}</span>
          <span className="text-xs text-muted-foreground">{runMeta}</span>
        </div>
        <div className="overflow-hidden rounded-2xl rounded-tl-md border border-border bg-card">

      {hasThought ? (
        <div className="border-b border-indigo-100 bg-indigo-50/70 text-indigo-950">
          <button
            type="button"
            onClick={() => setThoughtCollapsed((current) => !current)}
            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs font-medium"
          >
            <span className="flex items-center gap-2">
              {thoughtCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              思考过程
            </span>
          </button>
          {!thoughtCollapsed ? (
            <div className="max-h-64 overflow-auto whitespace-pre-wrap border-t border-indigo-100 bg-white/45 px-3 py-2 text-xs leading-relaxed text-slate-700">
              {run.thoughtContent}
            </div>
          ) : null}
        </div>
      ) : null}

          <MarkdownMessage content={displayContent} />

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

function MarkdownMessage({ content }: { content: string }) {
  return (
    <div className="agent-markdown px-4 py-3 text-sm leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
          pre: ({ children }) => (
            <CodeBlock code={nodeToText(children)} language={nodeToLanguage(children)}>
              {children}
            </CodeBlock>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function CodeBlock({
  code,
  language,
  children,
}: {
  code: string;
  language?: string;
  children: ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="group/code my-4 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 shadow-sm">
      <div className={`flex items-center border-b border-slate-200 bg-white/80 px-3 py-2 ${language ? 'justify-between' : 'justify-end'}`}>
        {language ? (
          <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
            {language}
          </span>
        ) : null}
        <button
          type="button"
          onClick={copyCode}
          className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre className="overflow-auto p-4 text-[12px] leading-[1.65]">
        {children}
      </pre>
    </div>
  );
}

function nodeToText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeToText).join('');
  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return nodeToText(props?.children);
  }
  return '';
}

function nodeToLanguage(node: ReactNode): string | undefined {
  if (Array.isArray(node)) {
    for (const item of node) {
      const language = nodeToLanguage(item);
      if (language) return language;
    }
    return undefined;
  }

  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { className?: string; children?: ReactNode } }).props;
    const match = props?.className?.match(/language-([\w-]+)/);
    if (match?.[1]) return match[1];
    return nodeToLanguage(props?.children);
  }

  return undefined;
}

function BackendPromptDebugBlock({ backendPrompt }: { backendPrompt: BackendPromptDebug }) {
  return (
    <details className="mb-2 overflow-hidden rounded-lg border border-blue-200 bg-blue-50 text-left text-blue-950">
      <summary className="cursor-pointer px-3 py-2 text-xs font-medium">
        发送到后端的完整 Prompt
      </summary>
      <div className="space-y-3 border-t border-blue-200 px-3 py-3 text-xs">
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded bg-white/70 px-2 py-1">
            <span className="font-medium">Agents：</span>
            <span>{backendPrompt.agents.join(', ') || '未指定'}</span>
          </div>
          <div className="rounded bg-white/70 px-2 py-1">
            <span className="font-medium">Snapshots：</span>
            <span>{backendPrompt.agentSnapshots.length}</span>
          </div>
        </div>

        <PromptDebugText title="prompt" content={backendPrompt.prompt} />
        <PromptDebugText title="userPrompt" content={backendPrompt.userPrompt} />

        {backendPrompt.agentSnapshots.map((snapshot) => (
          <details key={snapshot.agentId} className="rounded border border-blue-200 bg-white/70">
            <summary className="cursor-pointer px-2 py-1.5 font-medium">
              {snapshot.name} ({snapshot.agentId} → {snapshot.baseAgentId})
            </summary>
            <div className="space-y-2 border-t border-blue-100 p-2">
              <div className="flex flex-wrap gap-2 text-blue-900">
                <span>Runtime: {snapshot.runtime || '未指定'}</span>
                <span>Provider: {snapshot.provider || '未指定'}</span>
                <span>Tools: {snapshot.enabledTools.join(', ') || '无'}</span>
              </div>
              <PromptDebugText title="platform" content={snapshot.promptParts.platform} />
              <PromptDebugText title="everyTurn" content={snapshot.promptParts.everyTurn} />
              <PromptDebugText title="customAgent" content={snapshot.promptParts.customAgent || '未配置'} />
              <PromptDebugText title="finalSystemPrompt" content={snapshot.finalSystemPrompt} />
              <PromptDebugText title="finalPrompt" content={snapshot.finalPrompt} />
            </div>
          </details>
        ))}
      </div>
    </details>
  );
}

function PromptDebugText({ title, content }: { title: string; content: string }) {
  return (
    <div>
      <div className="mb-1 font-medium">{title}</div>
      <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded bg-white/80 p-2 font-mono text-[11px] leading-relaxed text-blue-950">
        {content}
      </pre>
    </div>
  );
}

function UserTurnBlock({
  turn,
  debugMode,
}: {
  turn: LocalTurn;
  debugMode: boolean;
}) {
  return (
    <div className="relative">
      <div className="ml-auto min-w-0 w-fit max-w-full">
        {debugMode && turn.backendPrompt ? (
          <BackendPromptDebugBlock backendPrompt={turn.backendPrompt} />
        ) : null}
        <div className="rounded-2xl rounded-tr-md bg-blue-500 px-4 py-3 text-sm leading-relaxed text-white">
          <div className="whitespace-pre-wrap">{turn.userMessage}</div>
        </div>
        <div className="mt-1 flex items-center justify-end gap-2 px-1">
          <span className="text-xs text-muted-foreground">{formatConversationTime(turn.createdAt)}</span>
        </div>
      </div>
      <div className="absolute -right-11 top-0 h-8 w-8 rounded-full bg-gradient-to-br from-purple-400 to-pink-400" />
    </div>
  );
}

export function ChatArea({
  session,
  settings,
  customAgents,
  connectionStatus,
  connectionError: _connectionError,
  onSendPrompt,
  onCancelTask,
  onPermissionResponse,
  onSettingsChange,
  onCreateSession,
  onSelectAgent,
  debugMode,
  rightPanelOpen,
  onToggleRightPanel,
}: ChatAreaProps) {
  const [prompt, setPrompt] = useState('');
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const previousSessionIdRef = useRef<string | undefined>();
  const shouldStickToBottomRef = useRef(true);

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
  const agentCounts = useMemo(() => countConversationAgents(session), [session]);
  const connected = connectionStatus === 'connected';
  const canSend = Boolean(
    connected && session && !session.id.startsWith('pending_') && !running && prompt.trim(),
  );

  useLayoutEffect(() => {
    const scrollElement = messagesScrollRef.current;
    if (!scrollElement) return;

    const sessionChanged = previousSessionIdRef.current !== session?.id;
    previousSessionIdRef.current = session?.id;

    if (sessionChanged || shouldStickToBottomRef.current) {
      requestAnimationFrame(() => {
        scrollElement.scrollTop = scrollElement.scrollHeight;
        shouldStickToBottomRef.current = true;
      });
    }
  }, [session?.id, session?.updatedAt, session?.turns.length]);

  function handleMessagesScroll() {
    const scrollElement = messagesScrollRef.current;
    if (!scrollElement) return;
    const distanceToBottom = scrollElement.scrollHeight - scrollElement.scrollTop - scrollElement.clientHeight;
    shouldStickToBottomRef.current = distanceToBottom < 120;
  }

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
          <div className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              <div className={`h-2 w-2 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`} />
              <span>{agentCounts.total} agents</span>
              {agentCounts.active > 0 ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-muted-foreground" />
              )}
              <span>{agentCounts.active} active</span>
            </div>
            <span>·</span>
            <span>{session ? `创建于 ${formatConversationTime(session.createdAt)}` : '未选择会话'}</span>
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

      <div
        ref={messagesScrollRef}
        onScroll={handleMessagesScroll}
        className="min-h-0 flex-1 overflow-auto [scrollbar-gutter:stable]"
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
            session.turns.map((turn) => (
              <section key={turn.id} className="space-y-3 px-11">
                <UserTurnBlock turn={turn} debugMode={debugMode} />
                <div className="space-y-3">
                  {turn.runs.length === 0 ? (
                    <div className="relative">
                      <div className="absolute -left-11 top-0 flex h-8 w-8 items-center justify-center rounded-lg bg-purple-500">
                        <Bot className="h-4 w-4 text-white" />
                      </div>
                      <div className="min-w-0 w-fit max-w-full">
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
                        backendPrompt={turn.backendPrompt}
                        customAgents={customAgents}
                        debugMode={debugMode}
                        onSelectAgent={onSelectAgent}
                      />
                    ))
                  )}
                </div>
              </section>
            ))
          )}
        </div>
      </div>

      <form
        onSubmit={submit}
        className="shrink-0 overflow-y-auto border-t border-border [scrollbar-gutter:stable]"
      >
        <div className="mx-auto max-w-4xl px-4 py-4 sm:px-6">
          <div className="mx-11 rounded-xl border border-border bg-card">
          {session && pendingPermissions.length > 0 ? (
            <div className="space-y-3 border-b border-border bg-amber-50/60 p-3">
              {pendingPermissions.map(({ turn, run, permission }) => (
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
    </main>
  );
}
