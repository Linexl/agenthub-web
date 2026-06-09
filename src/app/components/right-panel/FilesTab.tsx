import { RefreshCcw } from 'lucide-react';
import type { WorkspaceTreeNode, WorkspaceTreeResponse } from '../../types';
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
  const summaryItems = tree ? formatFileChangeSummary(tree.tree) : [];

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-4 pb-1 pt-0">
        <div className="flex min-h-10 min-w-0 items-center gap-2">
          <span className="shrink-0 text-sm font-semibold">文件变更</span>
          {summaryItems.length ? (
            summaryItems.map((item) => (
              <span key={item} className="min-w-0 truncate rounded-md bg-muted/60 px-2 py-1 text-xs text-muted-foreground">
                {item}
              </span>
            ))
          ) : (
            <span className="shrink-0 rounded-md bg-muted/60 px-2 py-1 text-xs text-muted-foreground">暂无变更</span>
          )}
          {loading ? (
            <RefreshCcw className="ml-auto h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
          ) : null}
        </div>
      </div>
      <div className="chat-scrollbar min-h-0 flex-1 overflow-auto px-4 pb-4 pt-0.5">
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

function formatFileChangeSummary(nodes: WorkspaceTreeNode[]) {
  const counts = countFileChanges(nodes);
  const items = [];
  if (counts.modified) items.push(`${counts.modified} files modified`);
  if (counts.added) items.push(`${counts.added} files added`);
  if (counts.deleted) items.push(`${counts.deleted} files deleted`);
  return items;
}

function countFileChanges(nodes: WorkspaceTreeNode[]) {
  return nodes.reduce(
    (counts, node) => {
      if (node.type === 'directory') {
        const childCounts = countFileChanges(node.children || []);
        counts.modified += childCounts.modified;
        counts.added += childCounts.added;
        counts.deleted += childCounts.deleted;
        return counts;
      }

      if (node.deleted || node.change?.status === 'deleted') counts.deleted += 1;
      else if (node.change?.status === 'added') counts.added += 1;
      else if (node.change?.status === 'modified' || node.change?.status === 'renamed') counts.modified += 1;
      return counts;
    },
    { modified: 0, added: 0, deleted: 0 },
  );
}
