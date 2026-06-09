import { FileText, RefreshCcw } from 'lucide-react';
import type { WorkspaceTreeResponse } from '../../types';
import { WorkspaceTree } from './WorkspaceTree';

export function FilesTab({
  tree,
  loading,
  onOpenFile,
  onPreviewFile,
  onDiffFile,
}: {
  tree: WorkspaceTreeResponse | null;
  loading: boolean;
  onOpenFile: (path: string) => void;
  onPreviewFile: (path: string) => void;
  onDiffFile: (path: string) => void;
}) {
  const changedCount = tree?.summary.filesChanged || 0;
  const additions = tree?.summary.additions || 0;
  const deletions = tree?.summary.deletions || 0;

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-border px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              <h3 className="text-sm font-semibold leading-none">Changed Files</h3>
            </div>
            <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              {tree ? (
                <>
                  <span>{changedCount} files modified</span>
                  <span className="text-emerald-600">+{additions}</span>
                  <span className="text-red-600">-{deletions}</span>
                </>
              ) : (
                <span>当前版本相对上一版本</span>
              )}
            </div>
          </div>
          {loading ? (
            <RefreshCcw className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
          ) : null}
        </div>
      </div>
      <div className="chat-scrollbar min-h-0 flex-1 overflow-auto p-4">
        {loading && !tree ? (
          <Empty text="正在加载文件树..." />
        ) : !tree || tree.tree.length === 0 ? (
          <Empty text="工作区目录下暂无文件" />
        ) : (
          <WorkspaceTree
            nodes={tree.tree}
            onOpenFile={onOpenFile}
            onPreviewFile={onPreviewFile}
            onDiffFile={onDiffFile}
          />
        )}
      </div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">{text}</div>;
}
