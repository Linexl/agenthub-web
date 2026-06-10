import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Code2,
  Edit3,
  Copy,
  FileText,
  Globe2,
  Presentation,
  ExternalLink,
  Maximize2,
  RefreshCcw,
  X,
} from 'lucide-react';
import { apiBaseUrl, requestPageTitle, workspaceFileRawPathUrl, workspaceFileRawUrl } from '../../api';
import { MarkdownMessage } from './MarkdownMessage';
import { PptxPreview } from '../preview/PptxPreview';
import type { ArtifactAction, ArtifactContent, SettingsState, TurnDiffCard } from '../../types';

export type ParsedArtifactType = 'html' | 'markdown' | 'pptx' | 'deployment' | 'code';

export type ParsedArtifact = {
  id: string;
  type: ParsedArtifactType;
  title: string;
  path: string;
  description?: string;
};

export type ParsedArtifactBlock =
  | { type: 'text'; content: string }
  | { type: 'artifact'; artifact: ParsedArtifact };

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
  pptx: {
    label: 'PPTX 幻灯片',
    description: '可作为幻灯片产物预览',
    icon: Presentation,
    accentClass: 'border-amber-200 bg-amber-50 text-amber-700',
    iconClass: 'bg-amber-100 text-amber-700',
  },
  deployment: {
    label: '访问部署',
    description: '可访问本地部署服务',
    icon: Globe2,
    accentClass: 'border-blue-200 bg-blue-50 text-blue-700',
    iconClass: 'bg-blue-100 text-blue-700',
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
  conversationId,
  settings,
  onReadArtifact,
  onArtifactAction,
}: {
  artifacts: ParsedArtifact[];
  conversationId: string;
  settings: SettingsState;
  onReadArtifact: (conversationId: string, path: string) => Promise<ArtifactContent>;
  onArtifactAction: (artifact: ParsedArtifact, action: ArtifactAction) => void;
}) {
  return (
    <div className="space-y-3">
      {artifacts.map((artifact) => (
        <WebPreviewArtifactCard
          key={artifact.id}
          artifact={artifact}
          conversationId={conversationId}
          settings={settings}
          onReadArtifact={onReadArtifact}
          onArtifactAction={onArtifactAction}
        />
      ))}
    </div>
  );
}

function WebPreviewArtifactCard({
  artifact,
  conversationId,
  settings,
  onReadArtifact,
  onArtifactAction,
}: {
  artifact: ParsedArtifact;
  conversationId: string;
  settings: SettingsState;
  onReadArtifact: (conversationId: string, path: string) => Promise<ArtifactContent>;
  onArtifactAction: (artifact: ParsedArtifact, action: ArtifactAction) => void;
}) {
  const meta = artifactTypeMeta[artifact.type];
  const [preview, setPreview] = useState<{
    artifact: ParsedArtifact;
    content: ArtifactContent;
    renderType: ParsedArtifactType;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const deploymentUrl = artifact.type === 'deployment' ? deploymentUrlFromArtifact(settings, artifact) : '';
  const [deploymentTitle, setDeploymentTitle] = useState(artifact.title);

  useEffect(() => {
    if (artifact.type === 'deployment' || artifact.type === 'pptx') {
      setPreview(null);
      setLoadError('');
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    setPreview(null);
    setLoadError('');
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
  }, [artifact, conversationId, onReadArtifact, reloadKey]);

  useEffect(() => {
    if (artifact.type !== 'deployment' || !deploymentUrl) return undefined;
    let cancelled = false;
    setDeploymentTitle(artifact.title);
    requestPageTitle(settings, deploymentUrl)
      .then((result) => {
        const title = result.title?.trim();
        if (!cancelled && title) setDeploymentTitle(title);
      })
      .catch(() => {
        if (!cancelled) setDeploymentTitle(artifact.title);
      });
    return () => {
      cancelled = true;
    };
  }, [artifact, deploymentUrl, reloadKey, settings]);

  const displayTitle = artifact.type === 'deployment' ? deploymentTitle : artifact.title;
  const isEditableArtifact = artifact.type !== 'pptx' && artifact.type !== 'deployment';

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border bg-muted/70 px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
          <span className="min-w-0 truncate text-sm font-medium text-foreground">{displayTitle}</span>
          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.accentClass}`}>
            {meta.label}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ArtifactActionButton label="刷新" onClick={() => setReloadKey((current) => current + 1)}>
            <RefreshCcw className="h-4 w-4" />
          </ArtifactActionButton>
          <ArtifactActionButton
            label={artifact.type === 'deployment' ? '打开外部窗口' : '全屏预览'}
            onClick={() => {
              if (artifact.type === 'deployment') {
                openExternalUrl(deploymentUrl);
                return;
              }
              setFullscreenOpen(true);
            }}
          >
            {artifact.type === 'deployment' ? <ExternalLink className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </ArtifactActionButton>
        </div>
      </div>
      <div
        className="artifact-preview-scrollbar relative max-h-[420px] min-h-64 w-full overflow-auto bg-white text-left"
      >
        <ArtifactCardPreview
          artifact={artifact}
          conversationId={conversationId}
          deploymentUrl={deploymentUrl}
          settings={settings}
          preview={preview}
          loading={loading}
          loadError={loadError}
        />
      </div>
      {isEditableArtifact ? (
        <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/60 px-4 py-3">
          <span aria-hidden="true" />
          <div className="flex shrink-0 items-center gap-2">
            <ArtifactPrimaryButton label="编辑" onClick={() => onArtifactAction(artifact, 'edit')}>
              <Edit3 className="h-3.5 w-3.5" />
            </ArtifactPrimaryButton>
          </div>
        </div>
      ) : (
        <div className="h-7 border-t border-border bg-muted/60" aria-hidden="true" />
      )}
      {fullscreenOpen ? (
        <ArtifactPreviewModal
          artifact={artifact}
          conversationId={conversationId}
          settings={settings}
          onReadArtifact={onReadArtifact}
          onClose={() => setFullscreenOpen(false)}
        />
      ) : null}
    </div>
  );
}

function ArtifactCardPreview({
  artifact,
  conversationId,
  deploymentUrl,
  settings,
  preview,
  loading,
  loadError,
}: {
  artifact: ParsedArtifact;
  conversationId: string;
  deploymentUrl?: string;
  settings: SettingsState;
  preview: {
    artifact: ParsedArtifact;
    content: ArtifactContent;
    renderType: ParsedArtifactType;
  } | null;
  loading: boolean;
  loadError: string;
}) {
  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50 text-sm text-slate-500">
        正在读取产物...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50 p-6">
        <div className="max-w-sm text-center">
          <div className="text-sm font-medium text-red-700">产物读取失败</div>
          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">{loadError}</p>
          <p className="mt-3 truncate font-mono text-[11px] text-slate-400">{artifact.path}</p>
        </div>
      </div>
    );
  }

  if (artifact.type === 'pptx') {
    return (
      <PptxPreview
        src={workspaceFileRawUrl(settings, conversationId, artifact.path)}
        height={420}
      />
    );
  }

  if (artifact.type === 'deployment') {
    return deploymentUrl ? (
      <iframe
        title={artifact.title}
        src={deploymentUrl}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
        className="h-[720px] min-h-[420px] w-full border-0 bg-white"
      />
    ) : (
      <div className="flex h-full items-center justify-center bg-slate-50 text-sm text-slate-500">
        部署地址无效
      </div>
    );
  }

  if (preview?.renderType === 'html') {
    return (
      <iframe
        title={preview.artifact.title}
        srcDoc={htmlPreviewSrcDoc(settings, conversationId, preview.content.path, preview.content.content)}
        sandbox="allow-scripts allow-forms allow-popups"
        className="h-[720px] min-h-[420px] w-full pointer-events-none border-0 bg-white"
      />
    );
  }

  if (preview?.renderType === 'markdown') {
    return (
      <div className="min-h-64 bg-white">
        <div className="px-3 py-2">
          <MarkdownMessage content={preview.content.content} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full items-center justify-center bg-slate-50 text-sm text-slate-500">
      暂不支持该产物预览
    </div>
  );
}

export function TurnDiffArtifactCard({
  diffCard,
  onOpenDiff,
}: {
  diffCard: TurnDiffCard;
  onOpenDiff: (path: string, scope?: 'file' | 'all') => void;
}) {
  const file = diffCard.file;
  const diffLines = createDiffPreviewLines(file.diff);

  return (
    <div className="w-full overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border bg-muted/70 px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Code2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate text-sm font-medium text-foreground">
            {file.path}
          </span>
          {file.additions > 0 ? (
            <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
              +{file.additions}
            </span>
          ) : null}
          {file.deletions > 0 ? (
            <span className="shrink-0 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
              -{file.deletions}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ArtifactActionButton label="复制路径" onClick={() => void copyArtifactPath(file.path)}>
            <Copy className="h-4 w-4" />
          </ArtifactActionButton>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onOpenDiff(file.path)}
        className="block w-full bg-[#0d1117] text-left font-mono text-xs"
      >
        <div className="flex">
          <div className="min-w-12 select-none border-r border-slate-800 px-3 py-3 text-right text-slate-500">
            {diffLines.map((line) => (
              <div key={line.key}>{line.number}</div>
            ))}
          </div>
          <div className="min-w-0 flex-1 py-3">
            {diffLines.map((line) => (
              <div key={line.key} className={`truncate px-3 ${previewDiffLineClass(line.kind)}`}>
                {line.text}
              </div>
            ))}
          </div>
        </div>
      </button>
      <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/60 px-4 py-2.5">
        <span className="min-w-0 truncate text-xs text-muted-foreground">
          {diffCard.summary.filesChanged} 个文件变更，
          <span className="font-medium text-emerald-600">+{diffCard.summary.additions}</span>
          {' '}
          <span className="font-medium text-red-600">-{diffCard.summary.deletions}</span>
        </span>
        <button
          type="button"
          onClick={() => onOpenDiff(file.path, 'all')}
          className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-blue-600 transition-colors hover:text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          查看全部 Diff →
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

function ArtifactPrimaryButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm transition-all hover:-translate-y-px hover:bg-primary/90 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:translate-y-0 active:shadow-sm"
    >
      {children}
      {label}
    </button>
  );
}

export function ArtifactPreviewModal({
  artifact,
  conversationId,
  settings,
  onReadArtifact,
  onClose,
}: {
  artifact: ParsedArtifact | null;
  conversationId: string;
  settings: SettingsState;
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
    if (artifact.type === 'pptx') {
      const abortController = new AbortController();
      const src = workspaceFileRawUrl(settings, conversationId, artifact.path);
      fetch(src, { signal: abortController.signal })
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
        })
        .catch((error) => {
          if (cancelled || abortController.signal.aborted) return;
          setLoadError(error instanceof Error ? error.message : '读取产物失败');
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });

      return () => {
        cancelled = true;
        abortController.abort();
      };
    }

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
  }, [artifact, conversationId, onReadArtifact, settings]);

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
              srcDoc={htmlPreviewSrcDoc(settings, conversationId, preview.content.path, preview.content.content)}
              sandbox="allow-scripts allow-forms allow-popups"
              className="h-full w-full border-0 bg-white"
            />
          ) : preview?.renderType === 'markdown' ? (
            <div className="h-full overflow-auto bg-white">
              <div className="mx-auto max-w-4xl px-8 py-6">
                <MarkdownMessage content={preview.content.content} />
              </div>
            </div>
          ) : artifact.type === 'pptx' ? (
            <PptxPreview
              src={workspaceFileRawUrl(settings, conversationId, artifact.path)}
              height="100%"
            />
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

export function parseArtifactsFromText(content: string): {
  content: string;
  artifacts: ParsedArtifact[];
  blocks: ParsedArtifactBlock[];
} {
  if (!content.trim()) return { content, artifacts: [], blocks: [] };

  const artifacts = new Map<string, ParsedArtifact>();
  const blocks: ParsedArtifactBlock[] = [];
  const markerPattern = /(?:^|\n)?[ \t]*(?:[-*]\s*)?(?:(?:`?new_production`?|已生成产物)\s*[:：]\s*(`?[^`\s，。,;；!！?？)\]}>]+?\.(?:html?|md|markdown|pptx)(?:[?#][^`\s，。,;；!！?？)\]}>]+)?`?)|`?new_deployment`?\s*[:：]\s*`?(\d{2,5})`?)/gi;
  const cleanedParts: string[] = [];
  let cursor = 0;

  for (const match of content.matchAll(markerPattern)) {
    const index = match.index ?? 0;
    const rawPath = match[1] || '';
    const rawPort = match[2] || '';
    const artifact = rawPort
      ? createDeploymentArtifact(rawPort)
      : createParsedArtifact(normalizeArtifactPath(rawPath));

    const textBefore = content.slice(cursor, index);
    appendTextBlock(blocks, cleanedParts, textBefore);

    if (artifact) {
      artifacts.set(artifact.id, artifact);
      blocks.push({ type: 'artifact', artifact });
    }
    cursor = index + match[0].length;
  }

  appendTextBlock(blocks, cleanedParts, content.slice(cursor));
  const dedupedBlocks = dedupeArtifactBlocks(blocks);
  const dedupedArtifacts = dedupedBlocks.flatMap((block) => block.type === 'artifact' ? [block.artifact] : []);

  return {
    content: cleanedParts.join('\n\n').replace(/\n{3,}/g, '\n\n').trim(),
    artifacts: dedupedArtifacts.length ? dedupedArtifacts.slice(0, 6) : Array.from(artifacts.values()).slice(0, 6),
    blocks: dedupedBlocks,
  };
}

function createParsedArtifact(path: string): ParsedArtifact | null {
  const type = artifactTypeFromPath(path);
  if (!path || !type) return null;
  return {
    id: `${type}:${path}`,
    type,
    title: titleFromArtifactPath(path),
    path,
  };
}

function createDeploymentArtifact(portValue: string): ParsedArtifact | null {
  const port = Number(portValue);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const path = String(port);
  return {
    id: `deployment:${path}`,
    type: 'deployment',
    title: `部署 ${path}`,
    path,
  };
}

function appendTextBlock(blocks: ParsedArtifactBlock[], cleanedParts: string[], text: string) {
  const content = normalizeArtifactText(text);
  if (!content) return;
  blocks.push({ type: 'text', content });
  cleanedParts.push(content);
}

function dedupeArtifactBlocks(blocks: ParsedArtifactBlock[]) {
  const seen = new Set<string>();
  return blocks.filter((block) => {
    if (block.type !== 'artifact') return true;
    if (seen.has(block.artifact.id)) return false;
    seen.add(block.artifact.id);
    return true;
  });
}

function normalizeArtifactText(text: string) {
  return text.replace(/\n{3,}/g, '\n\n').trim();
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
  if (/\.pptx$/.test(cleanPath)) return 'pptx';
  return undefined;
}

function titleFromArtifactPath(path: string) {
  const cleanPath = path.split(/[?#]/)[0];
  const filename = cleanPath.split('/').filter(Boolean).pop() || cleanPath;
  return filename.replace(/\.(html?|md|markdown|pptx)$/i, '');
}

function createDiffPreviewLines(diff: string) {
  const hunkStart = diff.split(/\r?\n/).findIndex((line) => line.startsWith('@@'));
  const sourceLines = diff.split(/\r?\n/).slice(hunkStart >= 0 ? hunkStart + 1 : 0);
  const lines = sourceLines.filter(Boolean).slice(0, 10);
  return lines.map((text, index) => ({
    key: `${index}-${text}`,
    number: index + 1,
    text,
    kind: text.startsWith('+') ? 'added' as const : text.startsWith('-') ? 'removed' as const : 'context' as const,
  }));
}

function previewDiffLineClass(kind: 'context' | 'added' | 'removed') {
  if (kind === 'added') return 'bg-emerald-900/30 text-emerald-300';
  if (kind === 'removed') return 'bg-red-900/30 text-red-300';
  return 'text-slate-400';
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
  if (artifact.type === 'deployment') {
    return {
      artifact,
      content: { path: artifact.path, name: artifact.title, size: 0, mimeType: 'text/html', content: '' },
      renderType: artifact.type,
    };
  }
  return {
    artifact,
    content: await onReadArtifact(conversationId, artifact.path),
    renderType: artifact.type,
  };
}

function deploymentUrlFromArtifact(settings: SettingsState, artifact: ParsedArtifact) {
  const port = Number(artifact.path);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return '';
  try {
    const url = new URL(apiBaseUrl(settings));
    url.port = String(port);
    url.pathname = '/';
    url.search = '';
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

function openExternalUrl(url: string) {
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

function htmlPreviewSrcDoc(settings: SettingsState, conversationId: string, path: string, content: string) {
  const baseUrl = workspaceFileRawPathUrl(settings, conversationId, path);
  const baseTag = `<base href="${escapeHtml(baseUrl)}">`;
  const rewrittenContent = rewriteRootRelativeAssetUrls(settings, conversationId, content);
  if (/<head[\s>]/i.test(rewrittenContent)) {
    return rewrittenContent.replace(/<head([^>]*)>/i, `<head$1>${baseTag}`);
  }
  if (/<html[\s>]/i.test(rewrittenContent)) {
    return rewrittenContent.replace(/<html([^>]*)>/i, `<html$1><head>${baseTag}</head>`);
  }
  return `${baseTag}${rewrittenContent}`;
}

function rewriteRootRelativeAssetUrls(settings: SettingsState, conversationId: string, content: string) {
  return content.replace(
    /\b(src|href|poster|data)=("|')\/(?!\/)([^"']*)\2/gi,
    (_match, attr: string, quote: string, assetPath: string) => (
      `${attr}=${quote}${workspaceFileRawPathUrl(settings, conversationId, assetPath)}${quote}`
    ),
  );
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
