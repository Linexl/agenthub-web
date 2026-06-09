import { useEffect, useMemo, useState } from 'react';
import type { WorkspaceDiffFile, WorkspaceDiffResponse } from '../../types';

export function DiffTab({
  diff,
  loading,
  activeFilePath,
}: {
  diff: WorkspaceDiffResponse | null;
  loading: boolean;
  activeFilePath?: string;
}) {
  const initialSelectedPath = useMemo(() => {
    if (!diff?.files.length) return '';
    return diff.files.find((file) => file.path === activeFilePath)?.path || diff.files[0].path;
  }, [activeFilePath, diff]);
  const [selectedFilePath, setSelectedFilePath] = useState(initialSelectedPath);

  useEffect(() => {
    setSelectedFilePath(initialSelectedPath);
  }, [initialSelectedPath]);

  const selectedFile = diff?.files.find((file) => file.path === selectedFilePath) || diff?.files[0];

  if (loading) return <Empty text="正在加载 Diff..." />;
  if (!diff) return <Empty text="暂无 Diff 数据" />;

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="shrink-0 px-4 pb-3 pt-2">
        <div className="flex min-h-10 items-center gap-2">
          <span className="shrink-0 text-sm font-semibold">变更摘要</span>
          <span className="shrink-0 rounded-md bg-muted/60 px-2 py-1 text-xs text-muted-foreground">
            {diff.summary.filesChanged} 个文件
          </span>
          <span className="shrink-0 rounded-md bg-blue-100 px-2 py-1 text-xs text-blue-600">
            +{diff.summary.additions} -{diff.summary.deletions}
          </span>
          {selectedFile?.path ? (
            <span className="min-w-0 truncate rounded-md bg-muted/60 px-2 py-1 font-mono text-xs text-muted-foreground">
              {selectedFile.path}
            </span>
          ) : null}
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[132px_minmax(0,1fr)] gap-3 px-4 pb-4">
        <div className="min-h-0 overflow-auto rounded-lg border border-border bg-card p-2">
          {diff.files.length === 0 ? (
            <div className="px-2 py-3 text-xs text-muted-foreground">没有文件变更。</div>
          ) : (
            diff.files.map((file) => {
              const selected = file.path === selectedFile?.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedFilePath(file.path)}
                  className={`w-full rounded-md px-2 py-1.5 text-left transition-colors ${
                    selected
                      ? 'bg-primary/10 text-primary ring-1 ring-primary/20'
                      : 'text-foreground hover:bg-accent hover:text-accent-foreground'
                  }`}
                  aria-current={selected ? 'true' : undefined}
                >
                  <div className="truncate text-xs font-medium" title={file.path}>{file.path}</div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">
                    <span className="text-emerald-600">+{file.additions}</span>
                    <span> </span>
                    <span className="text-red-600">-{file.deletions}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
        <div className="min-h-0 overflow-hidden rounded-lg border border-slate-800 bg-[#0d1117] font-mono text-[12px] shadow-sm">
          <div className="code-editor-scrollbar h-full overflow-auto">
            {!selectedFile ? (
              <Empty text="没有可显示的 Diff" dark />
            ) : (
              <DiffFileBlock file={selectedFile} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function DiffFileBlock({ file }: { file: WorkspaceDiffFile }) {
  if (file.binary) {
    return (
      <div className="p-4 text-[12px] leading-[1.55rem] text-slate-300">
        <div className="font-medium text-slate-100">{file.path}</div>
        <div className="mt-1">二进制文件已变更。</div>
      </div>
    );
  }

  return (
    <pre className="min-w-max whitespace-pre p-4 text-[12px] leading-[1.55rem] text-slate-200">
      {file.diff.split(/\r?\n/).map((line, index) => (
        <span key={index} className={lineClass(line)}>
          {line || ' '}
          {'\n'}
        </span>
      ))}
    </pre>
  );
}

function lineClass(line: string) {
  if (line.startsWith('+++') || line.startsWith('---')) return 'text-slate-400';
  if (line.startsWith('+')) return 'text-emerald-300';
  if (line.startsWith('-')) return 'text-red-300';
  if (line.startsWith('@@')) return 'text-sky-300';
  return 'text-slate-300';
}

function Empty({ text, dark }: { text: string; dark?: boolean }) {
  return (
    <div className={`flex h-full items-center justify-center p-6 text-sm ${dark ? 'text-slate-400' : 'text-muted-foreground'}`}>
      {text}
    </div>
  );
}
