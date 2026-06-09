import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Code2, FileText, GitCompare, Globe2, History, Maximize2, X } from 'lucide-react';
import { MarkdownMessage } from './MarkdownMessage';
import type { ArtifactAction, ArtifactContent } from '../../types';

export type ParsedArtifactType = 'html' | 'markdown';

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
};

export function ArtifactMessageBubble({
  artifacts,
  debugMode,
  onArtifactAction,
}: {
  artifacts: ParsedArtifact[];
  debugMode: boolean;
  onArtifactAction: (artifact: ParsedArtifact, action: ArtifactAction) => void;
}) {
  return (
    <div className="overflow-hidden rounded-2xl rounded-tl-md border border-border bg-card">
      <div className="divide-y divide-border/70">
        {artifacts.map((artifact) => (
          <ArtifactMessageItem
            key={artifact.id}
            artifact={artifact}
            debugMode={debugMode}
            onArtifactAction={onArtifactAction}
          />
        ))}
      </div>
    </div>
  );
}

function ArtifactMessageItem({
  artifact,
  debugMode,
  onArtifactAction,
}: {
  artifact: ParsedArtifact;
  debugMode: boolean;
  onArtifactAction: (artifact: ParsedArtifact, action: ArtifactAction) => void;
}) {
  const meta = artifactTypeMeta[artifact.type];
  const Icon = meta.icon;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onArtifactAction(artifact, 'preview')}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onArtifactAction(artifact, 'preview');
      }}
      className="group/artifact flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/60"
    >
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${meta.iconClass}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">{artifact.title}</span>
          <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${meta.accentClass}`}>
            {meta.label}
          </span>
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <span className="shrink-0">{artifact.description || '已生成产物'}</span>
          <span className="min-w-0 truncate font-mono text-[11px]">{artifact.path}</span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <ArtifactActionButton label="预览" onClick={() => onArtifactAction(artifact, 'preview')}>
          <Maximize2 className="h-3.5 w-3.5" />
        </ArtifactActionButton>
        <ArtifactActionButton label="Diff" onClick={() => onArtifactAction(artifact, 'diff')}>
          <GitCompare className="h-3.5 w-3.5" />
        </ArtifactActionButton>
        <ArtifactActionButton label="编辑" onClick={() => onArtifactAction(artifact, 'edit')}>
          <Code2 className="h-3.5 w-3.5" />
        </ArtifactActionButton>
        {debugMode ? (
          <ArtifactActionButton label="历史" onClick={() => onArtifactAction(artifact, 'history')}>
            <History className="h-3.5 w-3.5" />
          </ArtifactActionButton>
        ) : null}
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
  return undefined;
}

function titleFromArtifactPath(path: string) {
  const cleanPath = path.split(/[?#]/)[0];
  const filename = cleanPath.split('/').filter(Boolean).pop() || cleanPath;
  return filename.replace(/\.(html?|md|markdown)$/i, '');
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
