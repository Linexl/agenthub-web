import { ChevronDown, ChevronRight, Code2, Eye, FileText, GitCompare, Folder, FolderOpen } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { WorkspaceTreeNode } from '../../types';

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
    <div className="space-y-0.5">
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
  const paddingLeft = 8 + depth * 16;

  if (node.type === 'directory') {
    return (
      <div>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          className="flex h-8 w-full min-w-0 items-center gap-1.5 rounded-md pr-2 text-left text-sm hover:bg-accent"
          style={{ paddingLeft }}
        >
          {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
          {open ? <FolderOpen className="h-4 w-4 shrink-0 text-amber-600" /> : <Folder className="h-4 w-4 shrink-0 text-amber-600" />}
          <span className="min-w-0 flex-1 truncate">{node.name}</span>
          <ChangePill additions={change?.additions || 0} deletions={change?.deletions || 0} />
        </button>
        {open && node.children?.length ? (
          <div>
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
      className={`group/tree flex min-h-8 min-w-0 items-center gap-1.5 rounded-md pr-2 text-sm hover:bg-accent ${node.deleted ? 'opacity-70' : ''}`}
      style={{ paddingLeft: paddingLeft + 20 }}
    >
      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
      <button
        type="button"
        disabled={node.deleted}
        onClick={() => onOpenFile(node.path)}
        className="min-w-0 flex-1 truncate text-left disabled:cursor-not-allowed"
        title={node.path}
      >
        {node.name}
      </button>
      <ChangePill additions={change?.additions || 0} deletions={change?.deletions || 0} />
      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover/tree:opacity-100">
        <IconButton title="打开编辑" disabled={node.deleted || !node.editable} onClick={() => onOpenFile(node.path)}>
          <Code2 className="h-3.5 w-3.5" />
        </IconButton>
        <IconButton title="查看 Diff" onClick={() => onDiffFile(node.path)}>
          <GitCompare className="h-3.5 w-3.5" />
        </IconButton>
        <IconButton title="预览" disabled={!node.previewable || node.deleted} onClick={() => onPreviewFile(node.path)}>
          <Eye className="h-3.5 w-3.5" />
        </IconButton>
      </div>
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
      className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
      title={title}
      aria-label={title}
    >
      {children}
    </button>
  );
}

function ChangePill({ additions, deletions }: { additions: number; deletions: number }) {
  if (!additions && !deletions) return <span className="w-12 shrink-0 text-right text-[11px] text-muted-foreground"> </span>;
  return (
    <span className="w-12 shrink-0 text-right font-mono text-[11px]">
      <span className="text-emerald-600">+{additions}</span>
      <span className="text-muted-foreground"> </span>
      <span className="text-red-600">-{deletions}</span>
    </span>
  );
}
