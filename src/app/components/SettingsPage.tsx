import { Archive, Check, RotateCcw, Settings, ShieldCheck, ShieldX, Sparkles, Trash2 } from 'lucide-react';
import { AGENTS } from '../agenthub';
import { formatConversationTime } from '../time';
import type { ChatSession, SettingsState } from '../types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { Switch } from './ui/switch';
import { BaseAgentLogo } from './BaseAgentLogo';

type SettingsPageProps = {
  settings: SettingsState;
  archivedSessions: ChatSession[];
  onSettingsChange: (patch: Partial<SettingsState>) => void;
  onRestoreSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
};

export function SettingsPage({
  settings,
  archivedSessions,
  onSettingsChange,
  onRestoreSession,
  onDeleteSession,
}: SettingsPageProps) {
  function toggleDefaultAgent(agentId: string) {
    const selected = new Set(settings.selectedAgents);
    if (selected.has(agentId)) {
      selected.delete(agentId);
    } else {
      selected.add(agentId);
    }
    onSettingsChange({ selectedAgents: selected.size > 0 ? [...selected] : ['codex'] });
  }

  return (
    <main className="flex h-screen min-w-0 flex-1 flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-border px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-purple-600">
            <Settings className="h-4 w-4 text-white" />
          </div>
          <div>
            <h2 className="text-base font-semibold">设置</h2>
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-auto px-6 py-6">
        <div className="mx-auto max-w-3xl space-y-6">
          <section className="rounded-xl border border-border bg-card p-4">
            <div>
              <h3 className="text-sm font-semibold">连接</h3>
              <p className="mt-1 text-sm text-muted-foreground">配置本地 AgentHub HTTP API 服务地址。</p>
            </div>
            <label className="mt-3 block">
              <span className="mb-1 block text-xs text-muted-foreground">HTTP API 地址</span>
              <input
                value={settings.apiBaseUrl}
                onChange={(event) => onSettingsChange({ apiBaseUrl: event.target.value })}
                className="h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
          </section>

          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">默认 Agent</h3>
              <p className="mt-1 text-sm text-muted-foreground">新会话和发送消息时默认使用这些基础 Agent。</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {AGENTS.map((agent) => {
                const checked = settings.selectedAgents.includes(agent.id);
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => toggleDefaultAgent(agent.id)}
                    className={`min-h-[120px] rounded-lg border p-3 text-left transition-colors ${
                      checked ? 'border-blue-500 bg-blue-50' : 'border-border bg-card hover:bg-accent'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <BaseAgentLogo agentId={agent.id} />
                        <span className="text-sm font-medium">{agent.name}</span>
                      </div>
                      {checked ? <Check className="h-4 w-4 text-blue-600" /> : null}
                    </div>
                    <div className="line-clamp-3 text-xs text-muted-foreground">{agent.description}</div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <div>
              <h3 className="text-sm font-semibold">工具权限</h3>
              <p className="mt-1 text-sm text-muted-foreground">设置 Agent 工具调用的默认处理方式。</p>
            </div>
            <Select
              value={settings.toolApprovalMode}
              onValueChange={(value) =>
                onSettingsChange({
                  toolApprovalMode: value === 'deny-all' ? 'deny-all' : 'allow-all',
                })
              }
            >
              <SelectTrigger className="mt-3 h-10 w-[220px] rounded-lg bg-input-background" aria-label="工具权限">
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
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <div>
              <h3 className="text-sm font-semibold">Orchestrator</h3>
              <p className="mt-1 text-sm text-muted-foreground">配置群聊模式下的调度 Agent 和防无限调度限制。</p>
            </div>
            <div className="mt-4 grid gap-4">
              <label className="block">
                <span className="mb-1 block text-xs text-muted-foreground">基础 Agent</span>
                <Select
                  value={settings.orchestrator.baseAgentId}
                  onValueChange={(value) =>
                    onSettingsChange({
                      orchestrator: {
                        ...settings.orchestrator,
                        baseAgentId: value,
                      },
                    })
                  }
                >
                  <SelectTrigger className="h-10 w-[220px] rounded-lg bg-input-background" aria-label="Orchestrator 基础 Agent">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AGENTS.map((agent) => (
                      <SelectItem key={agent.id} value={agent.id}>
                        <BaseAgentLogo agentId={agent.id} className="h-5 w-5 rounded" />
                        <span>{agent.name}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-muted-foreground">System Prompt</span>
                <textarea
                  value={settings.orchestrator.systemPrompt}
                  onChange={(event) =>
                    onSettingsChange({
                      orchestrator: {
                        ...settings.orchestrator,
                        systemPrompt: event.target.value,
                      },
                    })
                  }
                  rows={7}
                  className="w-full resize-y rounded-lg border border-border bg-input-background px-3 py-2 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs text-muted-foreground">最大调度轮数</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={settings.orchestrator.maxDispatchRounds}
                    onChange={(event) =>
                      onSettingsChange({
                        orchestrator: {
                          ...settings.orchestrator,
                          maxDispatchRounds: clampSettingNumber(event.target.value, 1, 8),
                        },
                      })
                    }
                    className="h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-muted-foreground">同 Agent 最大调度次数</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={settings.orchestrator.maxDispatchesPerAgent}
                    onChange={(event) =>
                      onSettingsChange({
                        orchestrator: {
                          ...settings.orchestrator,
                          maxDispatchesPerAgent: clampSettingNumber(event.target.value, 1, 8),
                        },
                      })
                    }
                    className="h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
              </div>
            </div>
          </section>

          <section className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3">
            <div>
              <div className="mb-1 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">调试模式</h3>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">显示运行事件、工作区路径和底层状态信息。</p>
            </div>
            <Switch
              checked={settings.debugMode}
              onCheckedChange={(checked) => onSettingsChange({ debugMode: checked })}
              aria-label="调试模式"
            />
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <div className="mb-1 flex items-center gap-2">
                  <Archive className="h-4 w-4 text-muted-foreground" />
                  <h3 className="text-sm font-semibold">已归档会话</h3>
                </div>
                <p className="text-sm text-muted-foreground">恢复归档会话，或从本地记录中彻底删除。</p>
              </div>
              <span className="rounded bg-muted px-2 py-1 text-xs text-muted-foreground">
                {archivedSessions.length}
              </span>
            </div>

            {archivedSessions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
                暂无已归档会话。
              </div>
            ) : (
              <div className="space-y-2">
                {archivedSessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{session.title}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        归档于 {formatConversationTime(session.archivedAt || session.updatedAt)}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRestoreSession(session.id)}
                        className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-accent"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        恢复
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSession(session.id)}
                        className="flex items-center gap-1.5 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        彻底删除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

function clampSettingNumber(value: string, min: number, max: number) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, Math.min(max, parsed));
}
