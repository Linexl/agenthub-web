import { RefreshCcw } from 'lucide-react';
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
  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold">文件树</div>
            <div className="mt-1 text-xs text-muted-foreground">
              {tree ? `${tree.summary.filesChanged} 个文件，+${tree.summary.additions} -${tree.summary.deletions}` : '当前版本相对上一版本'}
            </div>
          </div>
          {loading ? <RefreshCcw className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-2">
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
