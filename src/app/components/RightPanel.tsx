import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  Code,
  Download,
  ExternalLink,
  Eye,
  File,
  FileText,
  GitCompare,
  History,
  Play,
  Terminal,
} from 'lucide-react';
import { eventText, extractArtifacts } from '../agenthub';
import type { ChatSession, ProxyEvent } from '../types';

type RightPanelProps = {
  session?: ChatSession;
  debugMode: boolean;
};

type Tab = 'preview' | 'code' | 'files' | 'diff' | 'events' | 'history';

function collectEvents(session?: ChatSession): ProxyEvent[] {
  return session?.turns.flatMap((turn) => turn.runs.flatMap((run) => run.events)) || [];
}

function extractText(event: ProxyEvent) {
  return eventText(event) || JSON.stringify(event.payload || event, null, 2);
}

function formatBytes(size: number) {
  if (!Number.isFinite(size) || size <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = size;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value >= 10 || unitIndex === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`;
}

export function RightPanel({ session, debugMode }: RightPanelProps) {
  const [tab, setTab] = useState<Tab>('preview');
  const events = useMemo(() => collectEvents(session), [session]);
  const artifacts = useMemo(() => extractArtifacts(events), [events]);
  const tabs = [
    ['preview', Eye, '预览'],
    ['code', Code, '代码'],
    ['files', FileText, '文件'],
    ['diff', GitCompare, '变更'],
    ...(debugMode ? ([['events', Code, '事件']] as const) : []),
    ['history', Clock, '历史'],
  ] as const;

  useEffect(() => {
    if (!debugMode && tab === 'events') {
      setTab('preview');
    }
  }, [debugMode, tab]);

  return (
    <aside className="flex h-screen w-[460px] shrink-0 flex-col border-l border-border bg-card">
      {debugMode ? (
        <div className="shrink-0 border-b border-border p-4">
          <div className="mb-1 text-xs font-medium uppercase text-muted-foreground">工作区</div>
          <div className="break-all rounded-lg border border-border bg-background px-3 py-2 text-xs">
            {session?.workspacePath || '未选择工作区'}
          </div>
        </div>
      ) : null}

      <div className="flex h-16 shrink-0 items-center gap-1 border-b border-border px-4">
        {tabs.map(([value, Icon, label]) => (
          <button
            key={value}
            onClick={() => setTab(value as Tab)}
            className={`flex h-full items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors ${
              tab === value
                ? 'border-blue-500 text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-4">
        {tab === 'preview' && (
          <div className="space-y-4">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Live Preview</h3>
                <div className="flex items-center gap-1">
                  <button type="button" className="rounded p-1.5 transition-colors hover:bg-accent">
                    <Play className="h-4 w-4" />
                  </button>
                  <button type="button" className="rounded p-1.5 transition-colors hover:bg-accent">
                    <Download className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs">
                <Circle className="h-2 w-2 fill-green-500 text-green-500" />
                <span className="truncate text-muted-foreground">
                  {artifacts.urls[0] || session?.workspacePath || 'waiting for preview link'}
                </span>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-border bg-white">
              <div className="aspect-[9/16] overflow-auto">
                <div className="min-h-full bg-gradient-to-br from-slate-50 to-slate-100">
                  <div className="bg-gradient-to-r from-blue-500 to-purple-600 p-8 text-center text-white">
                    <h1 className="mb-2 text-2xl font-bold">AgentHub Workspace</h1>
                    <p className="mb-4 text-sm opacity-90">
                      {session?.title || 'Create a session to start'}
                    </p>
                    {artifacts.urls[0] ? (
                      <a
                        href={artifacts.urls[0]}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-blue-600"
                      >
                        Open Preview
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    ) : (
                      <button className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-blue-600">
                        Waiting
                      </button>
                    )}
                  </div>
                  <div className="space-y-4 p-6">
                    <div className="grid grid-cols-2 gap-3">
                      {[0, 1, 2, 3].map((item) => (
                        <div key={item} className="rounded-lg border border-gray-200 bg-white p-3">
                          <div className="mb-2 aspect-square rounded-lg bg-gradient-to-br from-blue-100 to-purple-100" />
                          <div className="mb-1 h-3 w-3/4 rounded bg-gray-200" />
                          <div className="h-2 w-1/2 rounded bg-gray-100" />
                        </div>
                      ))}
                    </div>
                    <div className="rounded-lg border border-gray-200 bg-white p-4">
                      <div className="mb-2 h-4 w-2/3 rounded bg-gray-200" />
                      <div className="mb-1 h-3 w-full rounded bg-gray-100" />
                      <div className="h-3 w-5/6 rounded bg-gray-100" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {artifacts.urls.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">预览链接</h3>
                {artifacts.urls.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="block break-all rounded-lg border border-border bg-background px-3 py-2 text-sm transition-colors hover:bg-accent"
                  >
                    {url}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        )}

        {tab === 'code' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">代码块</h3>
              <span className="text-xs text-muted-foreground">{artifacts.codeBlocks.length} blocks</span>
            </div>
              {artifacts.codeBlocks.length === 0 ? (
                <p className="text-sm text-muted-foreground">尚未发现 fenced 代码块。</p>
              ) : (
                <div className="space-y-2">
                  {artifacts.codeBlocks.map((block, index) => (
                    <div key={`${block.language}-${index}`} className="overflow-hidden rounded-lg border border-border bg-background">
                      <div className="flex items-center justify-between border-b border-border bg-muted px-4 py-2">
                        <div className="flex items-center gap-2">
                          <Code className="h-4 w-4" />
                          <span className="text-sm font-medium">{block.language}</span>
                        </div>
                      </div>
                      <pre className="max-h-80 overflow-auto whitespace-pre-wrap bg-[#0d1117] px-4 py-3 text-xs leading-relaxed text-gray-200">
                        {block.code}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
          </div>
        )}

        {tab === 'files' && (
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">Changed Files</h3>
              {session?.filesUpdatedAt ? (
                <span className="text-xs text-muted-foreground">
                  {new Date(session.filesUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              ) : null}
            </div>
            {session?.filesTruncated ? (
              <div className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                文件数量较多，仅显示前 500 个。
              </div>
            ) : null}
            {!session ? (
              <p className="text-sm text-muted-foreground">请先创建或选择会话。</p>
            ) : (session.files || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">工作区目录下暂无文件。</p>
            ) : (
              <div className="space-y-1">
                {(session.files || []).map((file) => (
                  <div key={file.path} className="rounded-lg px-2 py-1.5 transition-colors hover:bg-accent">
                    <div className="flex items-start gap-2">
                      <File className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <div className="break-all text-sm font-medium leading-snug">{file.path}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>{formatBytes(file.size)}</span>
                          {file.updatedAt ? <span>{new Date(file.updatedAt).toLocaleString()}</span> : null}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'diff' && (
          <div>
            <h3 className="mb-2 text-sm font-semibold">Diff 文本</h3>
            {artifacts.diffs.length === 0 ? (
              <p className="text-sm text-muted-foreground">尚未检测到 diff 代码块。</p>
            ) : (
              <div className="space-y-2">
                {artifacts.diffs.map((diff, index) => (
                  <pre
                    key={index}
                    className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-[#0d1117] p-3 text-xs leading-relaxed text-gray-200"
                  >
                    {diff}
                  </pre>
                ))}
              </div>
            )}
          </div>
        )}

        {debugMode && tab === 'events' && (
          <div className="space-y-2">
            {events.length === 0 ? (
              <p className="text-sm text-muted-foreground">暂无代理事件。</p>
            ) : (
              events.map((event, index) => (
                <div key={index} className="rounded-lg border border-border bg-background p-3">
                  <div className="mb-1 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <Terminal className="h-3.5 w-3.5" />
                    <span>{event.agent || 'agent'}</span>
                    <span>{event.type || 'event'}</span>
                  </div>
                  <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-xs leading-relaxed">
                    {extractText(event)}
                  </pre>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'history' && (
          <div className="space-y-2">
            {session?.turns.map((turn) => (
              <div key={turn.id} className="rounded-lg border border-border bg-card p-3">
                <div className="mb-2 flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 line-clamp-2 text-sm font-medium">{turn.userMessage}</div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <History className="h-3.5 w-3.5" />
                      <span>{turn.runs.length} 次运行</span>
                      <span>·</span>
                      <span>{new Date(turn.createdAt).toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {!session || session.turns.length === 0 ? (
              <p className="text-sm text-muted-foreground">暂无版本历史。</p>
            ) : null}
          </div>
        )}
      </div>
    </aside>
  );
}
