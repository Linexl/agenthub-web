import { Maximize2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { WorkspaceDiffFile, WorkspaceDiffResponse } from '../../types';
import { FullscreenCodeModal } from './FullscreenCodeModal';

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
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    setSelectedFilePath(initialSelectedPath);
  }, [initialSelectedPath]);

  const selectedFile = diff?.files.find((file) => file.path === selectedFilePath) || diff?.files[0];
  const fullscreenSrcDoc = useMemo(
    () => fullscreenDiffHtml({
      content: selectedFile?.binary ? '二进制文件已变更。' : selectedFile?.diff || '',
      path: selectedFile?.path || '',
    }),
    [selectedFile],
  );

  if (loading) return <Empty text="正在加载 Diff..." />;
  if (!diff) return <Empty text="暂无 Diff 数据" />;

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="shrink-0 px-4 pb-3 pt-2">
        <div className="flex min-h-10 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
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
          <button
            type="button"
            disabled={!selectedFile}
            onClick={() => setFullscreenOpen(true)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            title="全屏查看"
            aria-label="全屏查看"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[132px_minmax(0,1fr)] gap-3 px-4 pb-4">
        <div className="min-h-0 space-y-1.5 overflow-auto pr-1">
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
                  className={`w-full rounded-md border px-2 py-1.5 text-left transition-colors ${
                    selected
                      ? 'border-primary/25 bg-primary/10 text-primary'
                      : 'border-transparent text-foreground hover:bg-accent hover:text-accent-foreground'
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
      {fullscreenOpen && selectedFile ? (
        <FullscreenCodeModal
          iframeRef={iframeRef}
          title={selectedFile.path.split(/[\\/]/).filter(Boolean).pop() || selectedFile.path}
          path={selectedFile.path}
          iframeTitle="全屏 Diff"
          srcDoc={fullscreenSrcDoc}
          onClose={() => setFullscreenOpen(false)}
        />
      ) : null}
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

function fullscreenDiffHtml({ content, path }: { content: string; path: string }) {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; height: 100vh; background: #0d1117; color: #e5e7eb; }
    pre { margin: 0; min-width: max-content; min-height: 100vh; padding: 18px; font: 13px/1.65 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; white-space: pre; tab-size: 2; }
    .meta { color: #94a3b8; }
    .add { color: #86efac; }
    .del { color: #fca5a5; }
    .hunk { color: #7dd3fc; }
    .line { color: #cbd5e1; }
    ::selection { background: rgba(59, 130, 246, 0.35); }
  </style>
</head>
<body>
  <pre aria-label="${escapeHtml(path)}">${renderDiffHtml(content)}</pre>
</body>
</html>`;
}

function renderDiffHtml(content: string) {
  return content.split(/\r?\n/).map((line) => {
    const className = line.startsWith('+++') || line.startsWith('---')
      ? 'meta'
      : line.startsWith('+')
        ? 'add'
        : line.startsWith('-')
          ? 'del'
          : line.startsWith('@@')
            ? 'hunk'
            : 'line';
    return `<span class="${className}">${escapeHtml(line || ' ')}</span>`;
  }).join('\n');
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char] || char));
}

function Empty({ text, dark }: { text: string; dark?: boolean }) {
  return (
    <div className={`flex h-full items-center justify-center p-6 text-sm ${dark ? 'text-slate-400' : 'text-muted-foreground'}`}>
      {text}
    </div>
  );
}
