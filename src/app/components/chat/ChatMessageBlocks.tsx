import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileText,
  Pin,
  RefreshCcw,
  ShieldAlert,
} from 'lucide-react';
import { AGENTS, ORCHESTRATOR_AGENT_ID, eventLabel, eventText, resolveAgentIdentity } from '../../agenthub';
import { formatElapsedTime, formatRelativeTime } from '../../time';
import { BaseAgentLogo } from '../BaseAgentLogo';
import { CustomAgentAvatar } from '../AgentAvatar';
import { MarkdownMessage } from './MarkdownMessage';
import {
  ArtifactMessageBubble,
  ParsedArtifact,
  parseArtifactsFromText,
} from './Artifacts';
import type {
  AgentRunView,
  AgentPromptSnapshot,
  ArtifactAction,
  ArtifactContent,
  BackendPromptDebug,
  ChatAttachment,
  CustomAgent,
  LocalTurn,
  OrchestratorSettings,
  PermissionDecision,
  PermissionReview,
  SettingsState,
} from '../../types';

function runStatusLabel(status: AgentRunView['status']) {
  if (status === 'running') return '工作中';
  if (status === 'error') return '失败';
  if (status === 'cancelled') return '已取消';
  return '已完成';
}

function ToggleTime({ iso, nowMs }: { iso: string; nowMs: number }) {
  const [expanded, setExpanded] = useState(false);
  const label = expanded ? formatFullTime(iso) : formatRelativeTime(iso, nowMs);

  return (
    <button
      type="button"
      onClick={() => setExpanded((current) => !current)}
      className="m-0 rounded-sm border-0 bg-transparent p-0 align-baseline leading-none hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      style={{ color: 'inherit', font: 'inherit' }}
      title={expanded ? '显示相对时间' : '显示完整时间'}
    >
      {label}
    </button>
  );
}

function formatFullTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const year = String(date.getFullYear());
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  const hour = pad2(date.getHours());
  const minute = pad2(date.getMinutes());
  const second = pad2(date.getSeconds());
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}

function pad2(value: number) {
  return String(value).padStart(2, '0');
}

function MessageActions({
  copyText,
  pinned,
  canRegenerate,
  showRegenerate = true,
  placement = 'floating',
  onRegenerate,
  onToggleContextPin,
}: {
  copyText: string;
  pinned?: boolean;
  canRegenerate?: boolean;
  showRegenerate?: boolean;
  placement?: 'floating' | 'compact-floating';
  onRegenerate?: () => void;
  onToggleContextPin?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const floating = placement === 'floating' || placement === 'compact-floating';
  const compact = placement === 'compact-floating';
  const hoverVisibleClass = floating
    ? 'opacity-0 transition-opacity group-hover/message:opacity-100 focus-visible:opacity-100'
    : 'opacity-70 transition-opacity group-hover/message:opacity-100 focus-visible:opacity-100';
  const rootClass = compact
    ? 'absolute bottom-0 right-0 z-10 flex items-center gap-0.5'
    : 'absolute bottom-0 right-0 z-10 flex items-center gap-1';

  async function copyMessage() {
    if (!copyText.trim()) return;
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={rootClass}>
      <button
        type="button"
        onClick={copyMessage}
        className={`flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${hoverVisibleClass}`}
        title={copied ? '已复制' : '复制'}
        aria-label={copied ? '已复制' : '复制'}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
      {showRegenerate ? (
        <button
          type="button"
          onClick={onRegenerate}
          disabled={!canRegenerate || !onRegenerate}
          className={`flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${hoverVisibleClass}`}
          title="重新生成"
          aria-label="重新生成"
        >
          <RefreshCcw className="h-3.5 w-3.5" />
        </button>
      ) : null}
      <button
        type="button"
        onClick={onToggleContextPin}
        disabled={!onToggleContextPin}
        className={`flex h-6 w-6 items-center justify-center rounded hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${
          pinned ? 'text-blue-600' : `text-muted-foreground hover:text-foreground ${hoverVisibleClass}`
        }`}
        title={pinned ? '取消长期上下文' : '固定为长期上下文'}
        aria-label={pinned ? '取消长期上下文' : '固定为长期上下文'}
      >
        <Pin className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function turnCopyText(turn: LocalTurn) {
  const parts = [turn.userMessage.trim()];
  if (turn.dispatches?.length) {
    parts.push(...turn.dispatches.map((dispatch) => `@${dispatch.agentName} - ${dispatch.title}\n${dispatch.instruction}`));
  }
  return parts.filter(Boolean).join('\n\n');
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

function getBaseAgent(identity: RunAgentIdentity) {
  return identity.baseAgentId ? AGENTS.find((agent) => agent.id === identity.baseAgentId) : undefined;
}

export function resolveRunAgentIdentity({
  agent,
  backendPrompt,
  customAgents,
}: {
  agent: string;
  backendPrompt?: BackendPromptDebug;
  customAgents: CustomAgent[];
}): RunAgentIdentity {
  return resolveAgentIdentity({
    agent,
    snapshots: backendPrompt?.agentSnapshots,
    customAgents,
  });
}

function RunAgentAvatar({
  identity,
  isOrchestrator,
  orchestratorAvatar,
}: {
  identity: RunAgentIdentity;
  isOrchestrator?: boolean;
  orchestratorAvatar?: Pick<OrchestratorSettings, 'avatarIcon' | 'avatarColor'>;
}) {
  if (isOrchestrator && orchestratorAvatar) {
    return (
      <CustomAgentAvatar
        agent={{
          name: 'Orchestrator',
          avatarIcon: orchestratorAvatar.avatarIcon,
          avatarColor: orchestratorAvatar.avatarColor,
        }}
      />
    );
  }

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

function findRunPromptSnapshot(run: AgentRunView, backendPrompt?: BackendPromptDebug) {
  if (!backendPrompt?.agentSnapshots.length) return undefined;

  return (
    backendPrompt.agentSnapshots.find((snapshot) => snapshot.agentId === run.agent) ||
    backendPrompt.agentSnapshots.find((snapshot) => snapshot.baseAgentId === run.agent)
  );
}

function RunPromptDebugBlock({ snapshot }: { snapshot: AgentPromptSnapshot }) {
  return (
    <details className="mb-2 overflow-hidden rounded-lg border border-blue-200 bg-blue-50 text-left text-blue-950">
      <summary className="cursor-pointer px-3 py-2 text-xs font-medium">
        发送到后端的完整 Prompt
      </summary>
      <div className="space-y-3 border-t border-blue-200 px-3 py-3 text-xs">
        <div className="rounded bg-white/70 px-2 py-1">
          <span className="font-medium">Agent名称：</span>
          <span>{snapshot.name}</span>
        </div>
        <PromptDebugText title="finalPrompt" content={snapshot.finalPrompt} />
      </div>
    </details>
  );
}

function AgentInfoCard({ identity }: { identity: RunAgentIdentity }) {
  const baseAgent = getBaseAgent(identity);
  const description =
    identity.customAgent?.description ||
    baseAgent?.description ||
    '当前 Agent 暂无更多描述信息。';
  const baseLabel = identity.customAgent && baseAgent ? baseAgent.name : '';

  return (
    <div className="absolute -left-11 top-10 z-30 w-72 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl">
      <div className="border-b border-border bg-muted/45 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-background p-1 shadow-sm">
            <RunAgentAvatar identity={identity} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{identity.name}</div>
            {baseLabel ? (
              <div className="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                <span className="shrink-0">基于</span>
                <span className="inline-flex min-w-0 max-w-full items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                  <span className="truncate">{baseLabel}</span>
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <div className="px-4 py-3">
        <div className="mb-2 flex items-center gap-2 text-center">
          <span className="h-px flex-1 bg-border" />
          <span className="shrink-0 text-xs font-semibold text-foreground">AGENT详情</span>
          <span className="h-px flex-1 bg-border" />
        </div>
        <div className="rounded-lg border border-border bg-muted/35 px-3 py-2.5">
          <div className="text-xs leading-6 text-muted-foreground">
            {description}
          </div>
        </div>
      </div>
    </div>
  );
}

function TypingDots() {
  return (
    <div className="flex min-h-[2.75rem] items-center gap-1 px-4 py-3" role="status" aria-label="输出中">
      <span className="h-2 w-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '0ms' }} />
      <span className="h-2 w-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '150ms' }} />
      <span className="h-2 w-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '300ms' }} />
    </div>
  );
}

export function PermissionCard({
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

export function RunBlock({
  run,
  backendPrompt,
  customAgents,
  debugMode,
  showThoughtProcess,
  nowMs,
  conversationId,
  settings,
  turnId,
  orchestratorAvatar,
  onReadArtifact,
  onArtifactAction,
  onRegenerate,
  onToggleContextPin,
  messageLabel,
}: {
  run: AgentRunView;
  backendPrompt?: BackendPromptDebug;
  customAgents: CustomAgent[];
  debugMode: boolean;
  showThoughtProcess: boolean;
  nowMs: number;
  conversationId: string;
  settings: SettingsState;
  turnId: string;
  orchestratorAvatar?: Pick<OrchestratorSettings, 'avatarIcon' | 'avatarColor'>;
  onReadArtifact: (conversationId: string, path: string) => Promise<ArtifactContent>;
  onArtifactAction: (artifact: ParsedArtifact, action: ArtifactAction) => void;
  onRegenerate?: () => void;
  onToggleContextPin: (params: { conversationId: string; turnId: string; runId?: string }) => void;
  messageLabel?: string;
}) {
  const hasThought = showThoughtProcess && Boolean(run.thoughtContent.trim());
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
  const parsedArtifactResult = useMemo(() => parseArtifactsFromText(run.content), [run.content]);
  const artifactBlocks = parsedArtifactResult.blocks;
  const hasArtifactBlocks = artifactBlocks.some((block) => block.type === 'artifact');
  const displayContent =
    hasArtifactBlocks
      ? errorText
      : parsedArtifactResult.content || errorText || (run.status === 'running' ? '' : '没有文本输出。');
  const showTypingInMainBubble = run.status === 'running' && !hasArtifactBlocks;
  const showTypingAfterArtifactBlocks = run.status === 'running' && hasArtifactBlocks;
  const identity = resolveRunAgentIdentity({ agent: run.agent, backendPrompt, customAgents });
  const isOrchestratorRun = run.agent === ORCHESTRATOR_AGENT_ID || identity.name === 'Orchestrator';
  const promptSnapshot = findRunPromptSnapshot(run, backendPrompt);
  const artifacts = parsedArtifactResult.artifacts;
  const [agentInfoOpen, setAgentInfoOpen] = useState(false);
  const agentInfoRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setThoughtCollapsed(!shouldAutoExpandThought);
  }, [shouldAutoExpandThought]);

  useEffect(() => {
    if (!agentInfoOpen) return;

    function closeOnOutsidePointer(event: PointerEvent) {
      const root = agentInfoRef.current;
      if (root?.contains(event.target as Node)) return;
      setAgentInfoOpen(false);
    }

    function closeOnScroll() {
      setAgentInfoOpen(false);
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    window.addEventListener('scroll', closeOnScroll, true);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      window.removeEventListener('scroll', closeOnScroll, true);
    };
  }, [agentInfoOpen]);

  return (
    <div className="relative" ref={agentInfoRef}>
      <button
        type="button"
        disabled={isOrchestratorRun}
        onClick={() => {
          if (!isOrchestratorRun) setAgentInfoOpen((open) => !open);
        }}
        className="absolute -left-11 top-0 h-8 w-8 rounded-lg outline-none ring-offset-background transition-transform enabled:hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-default"
        aria-label={`${identity.name} 详情`}
        title={`${identity.name} 详情`}
      >
        <RunAgentAvatar
          identity={identity}
          isOrchestrator={isOrchestratorRun}
          orchestratorAvatar={orchestratorAvatar}
        />
      </button>
      {agentInfoOpen && !isOrchestratorRun ? <AgentInfoCard identity={identity} /> : null}
      <div className="min-w-0 max-w-full">
        <div className="mb-2 flex items-baseline gap-2">
          <span className="text-sm font-medium leading-none">{identity.name}</span>
          <span className="text-xs leading-none text-muted-foreground">
            {run.status === 'running' ? (
              <>{runStatusLabel(run.status)} · {formatElapsedTime(run.createdAt, nowMs)}</>
            ) : (
              <>
                {runStatusLabel(run.status)} · <ToggleTime iso={run.updatedAt} nowMs={nowMs} />
              </>
            )}
          </span>
        </div>
        {debugMode && promptSnapshot ? <RunPromptDebugBlock snapshot={promptSnapshot} /> : null}
        <div className="space-y-2">
          {hasThought || displayContent || showTypingInMainBubble || (debugMode && importantEvents.length > 0) ? (
            <div className="w-fit max-w-full">
            <div className="group/message relative pb-8">
              <div
                className="overflow-hidden rounded-2xl rounded-tl-md border border-border bg-card"
                data-quotable-message="true"
                data-quote-source={messageLabel || identity.name}
              >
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

            {displayContent ? <MarkdownMessage content={displayContent} /> : null}
            {showTypingInMainBubble ? <TypingDots /> : null}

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
              {run.status !== 'running' ? (
                <MessageActions
                  copyText={displayContent || run.content || run.thoughtContent}
                  pinned={Boolean(run.pinnedContextAt)}
                  canRegenerate
                  onRegenerate={onRegenerate}
                  onToggleContextPin={() => onToggleContextPin({ conversationId, turnId, runId: run.runId })}
                />
              ) : null}
            </div>
          </div>
          ) : null}
          {hasArtifactBlocks ? (
            <div className="space-y-2">
              {artifactBlocks.map((block, index) => (
                block.type === 'text' ? (
                  <div key={`text-${index}`} className="w-fit max-w-full">
                    <div className="group/message relative pb-6">
                      <div
                        className="overflow-hidden rounded-2xl rounded-tl-md border border-border bg-card"
                        data-quotable-message="true"
                        data-quote-source={messageLabel || identity.name}
                      >
                        <MarkdownMessage content={block.content} />
                      </div>
                      {run.status !== 'running' ? (
                        <MessageActions
                          copyText={block.content}
                          pinned={Boolean(run.pinnedContextAt)}
                          canRegenerate
                          placement="compact-floating"
                          onRegenerate={onRegenerate}
                          onToggleContextPin={() => onToggleContextPin({ conversationId, turnId, runId: run.runId })}
                        />
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <ArtifactMessageBubble
                    key={`${block.artifact.id}-${index}`}
                    artifacts={[block.artifact]}
                    conversationId={conversationId}
                    settings={settings}
                    onReadArtifact={onReadArtifact}
                    onArtifactAction={onArtifactAction}
                  />
                )
              ))}
              {showTypingAfterArtifactBlocks ? (
                <div className="w-fit max-w-full overflow-hidden rounded-2xl rounded-tl-md border border-border bg-card">
                  <TypingDots />
                </div>
              ) : null}
            </div>
          ) : artifacts.length > 0 ? (
            <ArtifactMessageBubble
              artifacts={artifacts}
              conversationId={conversationId}
              settings={settings}
              onReadArtifact={onReadArtifact}
              onArtifactAction={onArtifactAction}
            />
          ) : null}
        </div>
      </div>
    </div>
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

export function UserTurnBlock({
  turn,
  orchestratorAvatar,
  nowMs,
  conversationId,
  onToggleContextPin,
  messageLabel,
}: {
  turn: LocalTurn;
  orchestratorAvatar?: Pick<OrchestratorSettings, 'avatarIcon' | 'avatarColor'>;
  nowMs: number;
  conversationId: string;
  onToggleContextPin: (params: { conversationId: string; turnId: string; runId?: string }) => void;
  messageLabel?: string;
}) {
  const copyText = turnCopyText(turn);

  if (turn.kind === 'orchestrator' || turn.kind === 'system') {
    return (
      <div className="relative">
        <div className="min-w-0 w-fit max-w-full">
          <div className="mb-2 flex items-baseline gap-2">
            <span className="text-sm font-medium leading-none">
              {turn.kind === 'orchestrator' ? 'Orchestrator' : '系统'}
            </span>
            <span className="text-xs leading-none text-muted-foreground">
              已完成 · <ToggleTime iso={turn.createdAt} nowMs={nowMs} />
            </span>
          </div>
          <div
            className="rounded-2xl rounded-tl-md border border-border bg-card px-4 py-3 text-sm leading-relaxed text-card-foreground"
            data-quotable-message="true"
            data-quote-source={messageLabel || (turn.kind === 'orchestrator' ? 'Orchestrator' : '系统')}
          >
            {turn.userMessage ? <div className="whitespace-pre-wrap">{turn.userMessage}</div> : null}
            {turn.dispatches?.length ? <DispatchCards dispatches={turn.dispatches} /> : null}
          </div>
        </div>
        {turn.kind === 'orchestrator' && orchestratorAvatar ? (
          <CustomAgentAvatar
            agent={{
              name: 'Orchestrator',
              avatarIcon: orchestratorAvatar.avatarIcon,
              avatarColor: orchestratorAvatar.avatarColor,
            }}
            className="absolute -left-11 top-0 h-8 w-8 rounded-lg"
            iconClassName="h-4 w-4 text-white"
          />
        ) : (
          <div className="absolute -left-11 top-0 flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500">
            <Bot className="h-4 w-4 text-white" />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="ml-auto min-w-0 w-fit max-w-full">
        <div className="mb-2 flex items-center justify-end gap-2">
          <span className="text-xs text-muted-foreground">
            <ToggleTime iso={turn.createdAt} nowMs={nowMs} />
          </span>
        </div>
        <div className="group/message relative pb-8">
          <div
            className="rounded-2xl rounded-tr-md bg-blue-500 px-4 py-3 text-sm leading-relaxed text-white"
            data-quotable-message="true"
            data-quote-source={messageLabel || '我'}
          >
            {turn.userMessage ? <div className="whitespace-pre-wrap">{turn.userMessage}</div> : null}
            {turn.attachments?.length ? (
              <div className={turn.userMessage ? 'mt-3 grid gap-2 sm:grid-cols-2' : 'grid gap-2 sm:grid-cols-2'}>
                {turn.attachments.map((attachment) => (
                  <UserAttachmentPreview key={attachment.id || attachment.path} attachment={attachment} />
                ))}
              </div>
            ) : null}
          </div>
          <MessageActions
            copyText={copyText}
            pinned={Boolean(turn.pinnedContextAt)}
            showRegenerate={false}
            onToggleContextPin={() => onToggleContextPin({ conversationId, turnId: turn.id })}
          />
        </div>
      </div>
      <div className="absolute -right-11 top-0 h-8 w-8 rounded-full bg-gradient-to-br from-purple-400 to-pink-400" />
    </div>
  );
}

function DispatchCards({ dispatches }: { dispatches: NonNullable<LocalTurn['dispatches']> }) {
  const numberColors = ['bg-blue-500', 'bg-purple-500', 'bg-emerald-500', 'bg-amber-500'];

  return (
    <div className="mt-3 grid gap-2">
      {dispatches.map((dispatch, index) => (
        <div
          key={`${dispatch.agentName}-${index}`}
          className="flex items-start gap-2 rounded-lg bg-accent px-3 py-2 text-accent-foreground"
        >
          <div
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded ${numberColors[index % numberColors.length]}`}
          >
            <span className="text-xs font-medium leading-none text-white">
              {index + 1}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">
              @{dispatch.agentName} - {dispatch.title}
            </div>
            <div className="mt-0.5 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
              {dispatch.instruction}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function UserAttachmentPreview({ attachment }: { attachment: ChatAttachment }) {
  const isImage = attachment.mimeType.startsWith('image/') && attachment.url;

  return (
    <div className="flex min-h-[64px] min-w-0 items-center gap-2 rounded-lg border border-blue-100 bg-white p-2 text-slate-900 shadow-sm">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-blue-100 bg-blue-50">
        {isImage ? (
          <img src={attachment.url} alt={attachment.name} className="h-full w-full object-cover" />
        ) : (
          <FileText className="h-5 w-5 text-blue-600" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-semibold" title={attachment.name}>{attachment.name}</div>
        <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500">
          <span className="truncate">{formatAttachmentSize(attachment.size)}</span>
          {attachment.mimeType ? (
            <>
              <span className="h-1 w-1 shrink-0 rounded-full bg-slate-300" />
              <span className="truncate">{formatAttachmentType(attachment.mimeType)}</span>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function formatAttachmentType(mimeType: string) {
  const [category, subtype] = mimeType.split('/');
  if (!category || !subtype) return mimeType;
  if (category === 'image') return subtype.toUpperCase();
  if (category === 'text') return subtype.toUpperCase();
  if (subtype === 'pdf') return 'PDF';
  return category.toUpperCase();
}

function formatAttachmentSize(size: number) {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  if (size >= 1024) return `${Math.ceil(size / 1024)} KB`;
  return `${size} B`;
}
