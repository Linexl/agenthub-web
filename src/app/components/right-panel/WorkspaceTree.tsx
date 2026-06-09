import { ChevronDown, ChevronRight, Code2, Eye, FileText, GitCompare, Folder, FolderOpen } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { WorkspaceNodeChange, WorkspaceTreeNode } from '../../types';

export function WorkspaceTree({
  nodes,
  onOpenFile,
  onPreviewFile,
  onDiffFile,
}: {
  nodes: WorkspaceTreeNode[];
  onOpenFile: (path: string) => void;
  onPreviewFile: (path: string) => void;
  onDiffFile: (path: string) => void;
}) {
  return (
    <div className="space-y-1">
      {nodes.map((node) => (
        <TreeNode
          key={node.path}
          node={node}
          depth={0}
          onOpenFile={onOpenFile}
          onPreviewFile={onPreviewFile}
          onDiffFile={onDiffFile}
        />
      ))}
    </div>
  );
}

function TreeNode({
  node,
  depth,
  onOpenFile,
  onPreviewFile,
  onDiffFile,
}: {
  node: WorkspaceTreeNode;
  depth: number;
  onOpenFile: (path: string) => void;
  onPreviewFile: (path: string) => void;
  onDiffFile: (path: string) => void;
}) {
  const [open, setOpen] = useState(depth < 2);
  const change = node.change;
  const paddingLeft = 8 + depth * 18;
  const isDeleted = node.deleted || change?.status === 'deleted';

  if (node.type === 'directory') {
    return (
      <div>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          className="flex h-8 w-full min-w-0 items-center gap-2 rounded-lg pr-2 text-left transition-colors hover:bg-accent"
          style={{ paddingLeft }}
        >
          {open ? (
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          {open ? (
            <FolderOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <span className="min-w-0 flex-1 truncate text-sm">{node.name}</span>
        </button>
        {open && node.children?.length ? (
          <div className="space-y-1">
            {node.children.map((child) => (
              <TreeNode
                key={child.path}
                node={child}
                depth={depth + 1}
                onOpenFile={onOpenFile}
                onPreviewFile={onPreviewFile}
                onDiffFile={onDiffFile}
              />
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={`group/tree flex min-h-8 min-w-0 items-center gap-2 rounded-lg pr-2 transition-colors hover:bg-accent ${isDeleted ? 'opacity-70' : ''}`}
      style={{ paddingLeft: paddingLeft + 20 }}
    >
      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
      <button
        type="button"
        disabled={isDeleted}
        onClick={() => onOpenFile(node.path)}
        className={`min-w-0 flex-1 truncate text-left disabled:cursor-not-allowed ${
          isDeleted ? 'line-through decoration-red-500 decoration-[1px]' : ''
        }`}
        title={node.path}
      >
        {node.name}
      </button>
      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover/tree:opacity-100">
        <IconButton title="打开编辑" disabled={isDeleted || !node.editable} onClick={() => onOpenFile(node.path)}>
          <Code2 className="h-3.5 w-3.5" />
        </IconButton>
        <IconButton title="查看 Diff" onClick={() => onDiffFile(node.path)}>
          <GitCompare className="h-3.5 w-3.5" />
        </IconButton>
        <IconButton title="预览" disabled={!node.previewable || isDeleted} onClick={() => onPreviewFile(node.path)}>
          <Eye className="h-3.5 w-3.5" />
        </IconButton>
      </div>
      <ChangeBadge change={isDeleted ? undefined : change} />
    </div>
  );
}

function IconButton({
  title,
  disabled,
  onClick,
  children,
}: {
  title: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
      title={title}
      aria-label={title}
    >
      {children}
    </button>
  );
}

function ChangeBadge({
  change,
  deleted,
  compact,
}: {
  change?: WorkspaceNodeChange;
  deleted?: boolean;
  compact?: boolean;
}) {
  const additions = change?.additions || 0;
  const deletions = change?.deletions || 0;
  if ((!change || change.status === 'unchanged') && !deleted && !additions && !deletions) {
    return <span className={compact ? 'w-10 shrink-0' : 'w-[4.75rem] shrink-0'} />;
  }

  const label = formatChangeLabel(change, deleted, compact);
  const tone = getChangeTone(change, deleted);

  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center rounded px-1.5 text-xs leading-none ${compact ? 'max-w-16' : 'max-w-[5.75rem]'} ${tone}`}
      title={label}
    >
      <span className="min-w-0 truncate">{label}</span>
    </span>
  );
}

function formatChangeLabel(change?: WorkspaceNodeChange, deleted?: boolean, compact?: boolean) {
  if (deleted || change?.status === 'deleted') return 'deleted';
  if (change?.status === 'added' && change.additions && !change.deletions) return `+${change.additions}`;
  if (!change) return '';
  if (compact) {
    const total = change.additions + change.deletions;
    return total ? `${total}` : change.status;
  }
  if (change.additions || change.deletions) return `+${change.additions} -${change.deletions}`;
  return change.status;
}

function getChangeTone(change?: WorkspaceNodeChange, deleted?: boolean) {
  if (deleted || change?.status === 'deleted') return 'bg-red-100 text-red-600';
  if (change?.status === 'added') return 'bg-green-100 text-green-600';
  if (change?.status === 'renamed') return 'bg-violet-100 text-violet-600';
  if (change?.status === 'modified' || change?.additions || change?.deletions) return 'bg-blue-100 text-blue-600';
  return 'bg-muted text-muted-foreground';
}
