import { GitCompare, RotateCcw } from 'lucide-react';
import type { WorkspaceVersion, WorkspaceVersionsResponse } from '../../types';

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
      <div className="space-y-2">
        {versions.versions.map((version) => (
          <div key={version.id} className="rounded-md border border-border bg-background p-3">
            <div className="mb-2 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{version.label}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{kindLabel(version.kind)}</span>
                </div>
                <div className="mt-1 truncate text-sm">{version.title}</div>
                <div className="mt-1 text-xs text-muted-foreground">{new Date(version.createdAt).toLocaleString()}</div>
              </div>
              <div className="shrink-0 text-right font-mono text-[11px]">
                <span className="text-emerald-600">+{version.summary.additions}</span>
                <span className="text-muted-foreground"> </span>
                <span className="text-red-600">-{version.summary.deletions}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onViewDiff(version)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-accent"
              >
                <GitCompare className="h-3.5 w-3.5" />
                查看 Diff
              </button>
              <button
                type="button"
                disabled={version.id === versions.currentVersionId}
                onClick={() => onRollback(version.id)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-accent disabled:cursor-not-allowed disabled:opacity-45"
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

function kindLabel(kind: WorkspaceVersion['kind']) {
  if (kind === 'manual') return '手动编辑';
  if (kind === 'rollback') return '回滚';
  if (kind === 'system') return '系统';
  return 'Agent 生成';
}

function Empty({ text }: { text: string }) {
  return <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">{text}</div>;
}
