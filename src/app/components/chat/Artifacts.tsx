import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Code2,
  Copy,
  ExternalLink,
  FileText,
  Globe2,
  MonitorUp,
  RefreshCcw,
  X,
} from 'lucide-react';
import { MarkdownMessage } from './MarkdownMessage';
import type { ArtifactAction, ArtifactContent } from '../../types';

export type ParsedArtifactType = 'html' | 'markdown' | 'code';

export type ParsedArtifact = {
  id: string;
  type: ParsedArtifactType;
  title: string;
  path: string;
  description?: string;
};

const artifactTypeMeta: Record<ParsedArtifactType, {
  label: string;
  description: string;
  icon: typeof Globe2;
  accentClass: string;
  iconClass: string;
}> = {
  html: {
    label: 'HTML 页面',
    description: '可作为网页产物预览',
    icon: Globe2,
    accentClass: 'border-cyan-200 bg-cyan-50 text-cyan-700',
    iconClass: 'bg-cyan-100 text-cyan-700',
  },
  markdown: {
    label: 'Markdown 文档',
    description: '可作为文档产物预览',
    icon: FileText,
    accentClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    iconClass: 'bg-emerald-100 text-emerald-700',
  },
  code: {
    label: '代码文件',
    description: '可查看 Diff 或继续编辑',
    icon: Code2,
    accentClass: 'border-violet-200 bg-violet-50 text-violet-700',
    iconClass: 'bg-violet-100 text-violet-700',
  },
};

export function ArtifactMessageBubble({
  artifacts,
  showCodeArtifacts,
  onArtifactAction,
}: {
  artifacts: ParsedArtifact[];
  showCodeArtifacts: boolean;
  onArtifactAction: (artifact: ParsedArtifact, action: ArtifactAction) => void;
}) {
  const webArtifacts = artifacts.filter((artifact) => artifact.type === 'html');
  const codeArtifacts = artifacts.filter((artifact) => artifact.type !== 'html');

  return (
    <div className="space-y-3">
      {webArtifacts.map((artifact) => (
        <WebPreviewArtifactCard key={artifact.id} artifact={artifact} onArtifactAction={onArtifactAction} />
      ))}
      {showCodeArtifacts && codeArtifacts.length > 0 ? (
        <CodeDiffArtifactCard artifacts={codeArtifacts} onArtifactAction={onArtifactAction} />
      ) : null}
    </div>
  );
}

function WebPreviewArtifactCard({
  artifact,
  onArtifactAction,
}: {
  artifact: ParsedArtifact;
  onArtifactAction: (artifact: ParsedArtifact, action: ArtifactAction) => void;
}) {
  const meta = artifactTypeMeta[artifact.type];

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border bg-muted/70 px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
          <span className="min-w-0 truncate text-sm font-medium text-foreground">{artifact.title}</span>
          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.accentClass}`}>
            {meta.label}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ArtifactActionButton label="刷新" onClick={() => onArtifactAction(artifact, 'preview')}>
            <RefreshCcw className="h-4 w-4" />
          </ArtifactActionButton>
          <ArtifactActionButton label="预览" onClick={() => onArtifactAction(artifact, 'preview')}>
            <ExternalLink className="h-4 w-4" />
          </ArtifactActionButton>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onArtifactAction(artifact, 'preview')}
        className="group/web-preview relative block aspect-video w-full overflow-hidden bg-gradient-to-br from-slate-50 via-white to-cyan-50 text-left"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(34,211,238,0.20),transparent_30%),radial-gradient(circle_at_78%_24%,rgba(59,130,246,0.16),transparent_28%)]" />
        <div className="absolute left-5 right-5 top-5 flex items-center justify-between rounded-md border border-white/80 bg-white/85 px-3 py-2 shadow-sm backdrop-blur">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-400" />
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
          </div>
          <span className="max-w-[56%] truncate font-mono text-[10px] text-slate-400">{artifact.path}</span>
        </div>
        <div className="relative flex h-full items-center justify-center px-6 pt-10">
          <div className="w-full max-w-md rounded-lg border border-white/80 bg-white/90 p-5 text-center shadow-xl shadow-cyan-950/10 backdrop-blur transition-transform group-hover/web-preview:scale-[1.01]">
            <div className="mx-auto mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-100 text-cyan-700">
              <Globe2 className="h-4 w-4" />
            </div>
            <div className="truncate text-lg font-semibold text-slate-950">{artifact.title}</div>
            <div className="mx-auto mt-2 max-w-xs truncate text-xs text-slate-500">{artifact.description || meta.description}</div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <span className="h-12 rounded-md bg-gradient-to-br from-cyan-300 to-blue-500" />
              <span className="h-12 rounded-md bg-gradient-to-br from-violet-300 to-fuchsia-500" />
              <span className="h-12 rounded-md bg-gradient-to-br from-emerald-300 to-teal-500" />
            </div>
          </div>
        </div>
      </button>
      <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/60 px-4 py-3">
        <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{artifact.path}</span>
        <div className="flex shrink-0 items-center gap-2">
          <ArtifactTextButton label="Diff" onClick={() => onArtifactAction(artifact, 'diff')} />
          <ArtifactPrimaryButton label="预览" onClick={() => onArtifactAction(artifact, 'preview')} />
        </div>
      </div>
    </div>
  );
}

function CodeDiffArtifactCard({
  artifacts,
  onArtifactAction,
}: {
  artifacts: ParsedArtifact[];
  onArtifactAction: (artifact: ParsedArtifact, action: ArtifactAction) => void;
}) {
  const primaryArtifact = artifacts[0];
  const diffLines = createPreviewDiffLines(primaryArtifact);
  const stats = createPreviewStats(artifacts);
  const summaryText = formatChangeSummary(artifacts);

  return (
    <div className="w-full overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border bg-muted/70 px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Code2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate text-sm font-medium text-foreground">
            {artifacts.length === 1 ? primaryArtifact.path : 'Workspace changes'}
          </span>
          <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
            +{stats.additions}
          </span>
          <span className="shrink-0 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
            -{stats.deletions}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ArtifactActionButton label="复制路径" onClick={() => void copyArtifactPath(artifacts.map((artifact) => artifact.path).join('\n'))}>
            <Copy className="h-4 w-4" />
          </ArtifactActionButton>
          <ArtifactActionButton label="编辑" onClick={() => onArtifactAction(primaryArtifact, 'edit')}>
            <Code2 className="h-4 w-4" />
          </ArtifactActionButton>
          <ArtifactActionButton label="预览" onClick={() => onArtifactAction(primaryArtifact, 'preview')}>
            <MonitorUp className="h-4 w-4" />
          </ArtifactActionButton>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onArtifactAction(primaryArtifact, 'diff')}
        className="block w-full bg-[#0d1117] text-left font-mono text-xs"
      >
        <div className="flex">
          <div className="min-w-12 select-none border-r border-slate-800 px-3 py-3 text-right text-slate-500">
            {diffLines.map((line) => (
              <div key={line.number}>{line.number}</div>
            ))}
          </div>
          <div className="min-w-0 flex-1 py-3">
            {diffLines.map((line) => (
              <div key={`${line.number}-${line.text}`} className={`truncate px-3 ${previewDiffLineClass(line.kind)}`}>
                {line.text}
              </div>
            ))}
          </div>
        </div>
      </button>
      <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/60 px-4 py-2.5">
        <span className="min-w-0 truncate text-xs text-muted-foreground">
          {summaryText}
        </span>
        <button
          type="button"
          onClick={() => onArtifactAction(primaryArtifact, 'diff')}
          className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          View diff →
        </button>
      </div>
    </div>
  );
}

function ArtifactActionButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <span
      role="button"
      tabIndex={0}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        onClick();
      }}
      className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      title={label}
      aria-label={label}
    >
      {children}
    </span>
  );
}

function ArtifactTextButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {label}
    </button>
  );
}

function ArtifactPrimaryButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {label}
    </button>
  );
}

export function ArtifactPreviewModal({
  artifact,
  conversationId,
  onReadArtifact,
  onClose,
}: {
  artifact: ParsedArtifact | null;
  conversationId: string;
  onReadArtifact: (conversationId: string, path: string) => Promise<ArtifactContent>;
  onClose: () => void;
}) {
  const [preview, setPreview] = useState<{
    artifact: ParsedArtifact;
    content: ArtifactContent;
    renderType: ParsedArtifactType;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setPreview(null);
    setLoadError('');
    if (!artifact) return;

    setLoading(true);
    loadArtifactPreview(conversationId, artifact, onReadArtifact)
      .then((result) => {
        if (!cancelled) setPreview(result);
      })
      .catch((error) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : '读取产物失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [artifact, conversationId, onReadArtifact]);

  if (!artifact) return null;
  const displayArtifact = preview?.artifact || artifact;
  const meta = artifactTypeMeta[displayArtifact.type];

  return (
    <div className="fixed inset-0 z-50 flex bg-black/55 p-4">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4">
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-semibold text-slate-900">{displayArtifact.title}</span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                {meta.label}
              </span>
            </div>
            <p className="truncate font-mono text-[11px] text-slate-400">{displayArtifact.path}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label="关闭预览"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 bg-slate-50">
          {loading ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              正在读取产物...
            </div>
          ) : loadError ? (
            <div className="flex h-full items-center justify-center p-8">
              <div className="max-w-md rounded-xl border border-red-200 bg-white p-5 text-center shadow-sm">
                <div className="text-sm font-medium text-red-700">产物读取失败</div>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">{loadError}</p>
                <p className="mt-3 break-all rounded-lg bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-500">
                  {artifact.path}
                </p>
              </div>
            </div>
          ) : preview?.renderType === 'html' ? (
            <iframe
              title={displayArtifact.title}
              srcDoc={preview.content.content}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              className="h-full w-full border-0 bg-white"
            />
          ) : preview?.renderType === 'markdown' ? (
            <div className="h-full overflow-auto bg-white">
              <div className="mx-auto max-w-4xl px-8 py-6">
                <MarkdownMessage content={preview.content.content} />
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center p-8">
              <div className="max-w-md rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  {artifact.type === 'html' ? <Globe2 className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                </div>
                <div className="text-sm font-medium text-slate-900">暂不支持该产物预览</div>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  当前版本支持 HTML 和 Markdown 文件，并按路径后缀直接识别。
                </p>
                <p className="mt-3 break-all rounded-lg bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-500">
                  {artifact.path}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function parseArtifactsFromText(content: string): { content: string; artifacts: ParsedArtifact[] } {
  if (!content.trim()) return { content, artifacts: [] };

  const artifacts = new Map<string, ParsedArtifact>();
  const artifactLinePattern = /^\s*(?:[-*]\s*)?已生成产物\s*[:：]\s*(.+?)\s*$/gim;
  const cleanedContent = content.replace(artifactLinePattern, (_line, rawPath: string) => {
    const path = normalizeArtifactPath(rawPath);
    addParsedArtifact(artifacts, path);
    return '';
  });

  return {
    content: cleanedContent.replace(/\n{3,}/g, '\n\n').trim(),
    artifacts: Array.from(artifacts.values()).slice(0, 6),
  };
}

function addParsedArtifact(artifacts: Map<string, ParsedArtifact>, path: string) {
  if (!path || artifacts.has(path)) return;
  const type = artifactTypeFromPath(path);
  if (!type) return;
  artifacts.set(path, {
    id: `${type}:${path}`,
    type,
    title: titleFromArtifactPath(path),
    path,
  });
}

function normalizeArtifactPath(path?: string) {
  return (path || '')
    .trim()
    .replace(/^["'`<]|["'`>，。,.;；!！?？]+$/g, '')
    .replace(/\\/g, '/');
}

function artifactTypeFromPath(path: string): ParsedArtifactType | undefined {
  const cleanPath = path.split(/[?#]/)[0].toLowerCase();
  if (/\.html?$/.test(cleanPath)) return 'html';
  if (/\.(md|markdown)$/.test(cleanPath)) return 'markdown';
  if (/\.(tsx?|jsx?|css|scss|sass|less|json|mjs|cjs|vue|svelte|py|rs|go|java|kt|swift|php|rb|cs|cpp|c|h|sql|yaml|yml|toml|xml)$/.test(cleanPath)) {
    return 'code';
  }
  return undefined;
}

function titleFromArtifactPath(path: string) {
  const cleanPath = path.split(/[?#]/)[0];
  const filename = cleanPath.split('/').filter(Boolean).pop() || cleanPath;
  return filename.replace(/\.(html?|md|markdown|tsx?|jsx?|css|scss|sass|less|json|mjs|cjs|vue|svelte|py|rs|go|java|kt|swift|php|rb|cs|cpp|c|h|sql|yaml|yml|toml|xml)$/i, '');
}

function createPreviewStats(artifacts: ParsedArtifact[]) {
  const seed = artifacts
    .flatMap((artifact) => Array.from(artifact.path))
    .reduce((sum, character) => sum + character.charCodeAt(0), 0);
  return {
    additions: 18 + (seed % 84),
    deletions: 2 + (seed % 19),
  };
}

function createPreviewDiffLines(artifact: ParsedArtifact) {
  const extension = artifact.path.split(/[?#]/)[0].split('.').pop()?.toLowerCase() || '';
  if (artifact.type === 'markdown') {
    return [
      { number: 12, kind: 'context', text: '## 项目说明' },
      { number: 13, kind: 'added', text: `+ 新增 ${artifact.title} 内容结构` },
      { number: 14, kind: 'added', text: '+ 补充关键流程、配置和使用说明' },
      { number: 15, kind: 'context', text: '---' },
    ] as const;
  }

  if (extension === 'json') {
    return [
      { number: 7, kind: 'context', text: '{' },
      { number: 8, kind: 'removed', text: '-  "preview": false,' },
      { number: 9, kind: 'added', text: '+  "preview": true,' },
      { number: 10, kind: 'added', text: '+  "artifactCard": "high-fidelity"' },
    ] as const;
  }

  if (extension === 'css' || extension === 'scss' || extension === 'less') {
    return [
      { number: 31, kind: 'context', text: '.artifact-card {' },
      { number: 32, kind: 'removed', text: '-  border: 1px solid var(--border);' },
      { number: 33, kind: 'added', text: '+  box-shadow: 0 10px 32px rgba(15, 23, 42, 0.10);' },
      { number: 34, kind: 'added', text: '+  overflow: hidden;' },
    ] as const;
  }

  return [
    { number: 23, kind: 'context', text: '<div className="min-h-0 flex-1">' },
    { number: 24, kind: 'removed', text: '-  <ArtifactMessageItem />' },
    { number: 25, kind: 'added', text: '+  <WebPreviewArtifactCard />' },
    { number: 26, kind: 'added', text: '+  <CodeDiffArtifactCard />' },
  ] as const;
}

function previewDiffLineClass(kind: 'context' | 'added' | 'removed') {
  if (kind === 'added') return 'bg-emerald-900/30 text-emerald-300';
  if (kind === 'removed') return 'bg-red-900/30 text-red-300';
  return 'text-slate-400';
}

function formatChangeSummary(artifacts: ParsedArtifact[]) {
  const count = artifacts.length;
  const fileWord = count === 1 ? 'file' : 'files';
  return `${count} ${fileWord} added`;
}

async function copyArtifactPath(path: string) {
  try {
    await navigator.clipboard.writeText(path);
  } catch {
    // Clipboard permission can be unavailable in embedded previews.
  }
}

async function loadArtifactPreview(
  conversationId: string,
  artifact: ParsedArtifact,
  onReadArtifact: (conversationId: string, path: string) => Promise<ArtifactContent>,
) {
  return {
    artifact,
    content: await onReadArtifact(conversationId, artifact.path),
    renderType: artifact.type,
  };
}
