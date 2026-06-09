import { ChevronDown, ChevronRight, GitCompare, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import type { WorkspaceVersion, WorkspaceVersionsResponse } from '../../types';
import { ChangeBadge } from './WorkspaceTree';

export function HistoryTab({
  versions,
  loading,
  onViewDiff,
  onRollback,
}: {
  versions: WorkspaceVersionsResponse | null;
  loading: boolean;
  onViewDiff: (version: WorkspaceVersion) => void;
  onRollback: (versionId: string) => void;
}) {
  if (loading && !versions) return <Empty text="正在加载版本历史..." />;
  if (!versions || versions.versions.length === 0) return <Empty text="暂无版本历史" />;

  return (
    <div className="h-full overflow-auto p-3">
      <div className="space-y-1">
        {versions.versions.map((version) => (
          <HistoryRow
            key={version.id}
            version={version}
            isCurrent={version.id === versions.currentVersionId}
            onViewDiff={onViewDiff}
            onRollback={onRollback}
          />
        ))}
      </div>
    </div>
  );
}

function HistoryRow({
  version,
  isCurrent,
  onViewDiff,
  onRollback,
}: {
  version: WorkspaceVersion;
  isCurrent: boolean;
  onViewDiff: (version: WorkspaceVersion) => void;
  onRollback: (versionId: string) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-lg border border-border bg-background transition-colors hover:bg-accent">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-10 w-full min-w-0 items-center gap-2 px-2.5 py-1.5 text-left"
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="min-w-0 truncate whitespace-nowrap text-sm text-foreground">
            {new Date(version.createdAt).toLocaleString()}
          </span>
          {isCurrent ? (
            <span className="shrink-0 rounded bg-green-100 px-1.5 py-0.5 text-[11px] text-green-600">当前版本</span>
          ) : null}
        </span>
        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
          {kindLabel(version.kind)}
        </span>
        <ChangeBadge change={versionSummaryChange(version)} />
        {open ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
      </button>
      {open ? (
        <div className="border-t border-border px-2.5 py-2">
          <div className="space-y-1 text-xs">
            <div className="flex gap-2">
              <span className="w-14 shrink-0 text-muted-foreground">版本</span>
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">{version.label}</span>
            </div>
            <div className="flex gap-2">
              <span className="w-14 shrink-0 text-muted-foreground">标题</span>
              <span className="min-w-0 flex-1 text-foreground">{version.title}</span>
            </div>
            {version.description ? (
              <div className="flex gap-2">
                <span className="w-14 shrink-0 text-muted-foreground">说明</span>
                <span className="min-w-0 flex-1 text-muted-foreground">{version.description}</span>
              </div>
            ) : null}
            {version.relatedPaths?.length ? (
              <div className="flex gap-2">
                <span className="w-14 shrink-0 text-muted-foreground">文件</span>
                <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
                  {version.relatedPaths.join(', ')}
                </span>
              </div>
            ) : null}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onViewDiff(version)}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-background px-2 text-xs font-medium hover:bg-accent"
            >
              <GitCompare className="h-3.5 w-3.5" />
              查看 Diff
            </button>
            <button
              type="button"
              disabled={isCurrent}
              onClick={() => onRollback(version.id)}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-background px-2 text-xs font-medium hover:bg-accent disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              回滚
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function versionSummaryChange(version: WorkspaceVersion) {
  return {
    status: 'modified' as const,
    additions: version.summary.additions,
    deletions: version.summary.deletions,
  };
}

function kindLabel(kind: WorkspaceVersion['kind']) {
  if (kind === 'manual') return '手动编辑';
  if (kind === 'rollback') return '回滚';
  if (kind === 'system') return '系统';
  return 'Agent 产物';
}

function Empty({ text }: { text: string }) {
  return <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">{text}</div>;
}
