import { Check, Settings, ShieldCheck, ShieldX, Sparkles } from 'lucide-react';
import { AGENTS } from '../agenthub';
import type { SettingsState } from '../types';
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
  onSettingsChange: (patch: Partial<SettingsState>) => void;
};

export function SettingsPage({
  settings,
  onSettingsChange,
}: SettingsPageProps) {
  function selectDefaultAgent(agentId: string) {
    onSettingsChange({ selectedAgents: [agentId] });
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
              <p className="mt-1 text-sm text-muted-foreground">配置本地 AgentHub WebSocket 服务地址。</p>
            </div>
            <label className="mt-3 block">
              <span className="mb-1 block text-xs text-muted-foreground">WebSocket 地址</span>
              <input
                value={settings.wsUrl}
                onChange={(event) => onSettingsChange({ wsUrl: event.target.value })}
                className="h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
          </section>

          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">默认 Agent</h3>
              <p className="mt-1 text-sm text-muted-foreground">新会话和发送消息时默认使用一个基础 Agent。</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {AGENTS.map((agent) => {
                const checked = settings.selectedAgents[0] === agent.id;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => selectDefaultAgent(agent.id)}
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
        </div>
      </div>
    </main>
  );
}
