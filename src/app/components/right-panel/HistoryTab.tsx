import { GitCompare, RotateCcw } from 'lucide-react';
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
          <div
            key={version.id}
            className="flex min-h-10 min-w-0 items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 transition-colors hover:bg-accent"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="shrink-0 text-sm font-semibold">{version.label}</span>
              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                {kindLabel(version.kind)}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm">{version.title}</span>
              <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                {new Date(version.createdAt).toLocaleString()}
              </span>
            </div>
            <ChangeBadge change={versionSummaryChange(version)} />
            <div className="flex shrink-0 items-center gap-1">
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
                disabled={version.id === versions.currentVersionId}
                onClick={() => onRollback(version.id)}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-background px-2 text-xs font-medium hover:bg-accent disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                回滚
              </button>
            </div>
          </div>
        ))}
      </div>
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
  return 'Agent 生成';
}

function Empty({ text }: { text: string }) {
  return <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">{text}</div>;
}
