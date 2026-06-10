import { useEffect, useState } from 'react';
import { Copy, ExternalLink, RefreshCcw } from 'lucide-react';
import { readWorkspaceFile, workspaceFileRawPathUrl, workspaceFileRawUrl } from '../../api';
import type { SettingsState, WorkspaceFileContent } from '../../types';
import { MarkdownMessage } from '../chat/MarkdownMessage';
import { PptxPreview } from '../preview/PptxPreview';

export function PreviewTab({
  conversationId,
  settings,
  path,
}: {
  conversationId: string;
  settings: SettingsState;
  path?: string;
}) {
  const [file, setFile] = useState<WorkspaceFileContent | null>(null);
  const [loading, setLoading] = useState(false);

  function load() {
    if (!path) return;
    if (previewTypeFromPath(path) === 'pptx') {
      setLoading(false);
      setFile({
        path,
        name: path.split('/').pop() || path,
        size: 0,
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        content: '',
        editable: false,
        binary: true,
      });
      return;
    }
    setLoading(true);
    readWorkspaceFile(settings, conversationId, path)
      .then((response) => setFile(response.file))
      .catch(() => setFile(null))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    setFile(null);
    if (path) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, path, settings]);

  if (!path) return <Empty text="请选择一个可预览产物" />;

  const previewType = previewTypeFromPath(path);
  if (!previewType) return <Empty text="当前文件不支持预览" path={path} />;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-4 pb-1 pt-0">
        <div className="min-w-0 flex-1 rounded-md bg-muted/60 px-2 py-1 font-mono text-xs text-muted-foreground">
          <div className="truncate">{path}</div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void navigator.clipboard.writeText(path)}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            title="复制路径"
            aria-label="复制路径"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={load}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            title="刷新预览"
            aria-label="刷新预览"
          >
            <RefreshCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            disabled={!file}
            onClick={() => {
              if (previewType === 'pptx' && path) {
                window.open(workspaceFileRawUrl(settings, conversationId, path), '_blank', 'noopener,noreferrer');
                return;
              }
              openPreviewWindow(file, previewType);
            }}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
            title="打开外部窗口"
            aria-label="打开外部窗口"
          >
            <ExternalLink className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 bg-background">
        {loading ? (
          <Empty text="正在读取产物..." />
        ) : !file ? (
          <Empty text="请选择一个可预览产物" />
        ) : previewType === 'html' ? (
          <iframe
            title={file.name}
            srcDoc={htmlPreviewSrcDoc(settings, conversationId, file.path, file.content)}
            sandbox="allow-scripts allow-forms allow-popups"
            className="h-full w-full border-0 bg-white"
          />
        ) : previewType === 'pptx' ? (
          <PptxPreview
            src={workspaceFileRawUrl(settings, conversationId, path)}
            height="100%"
          />
        ) : (
          <div className="h-full overflow-auto bg-white">
            <div className="px-6 py-5">
              <MarkdownMessage content={file.content} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function previewTypeFromPath(path: string) {
  if (/\.html?$/i.test(path)) return 'html';
  if (/\.(md|markdown)$/i.test(path)) return 'markdown';
  if (/\.pptx$/i.test(path)) return 'pptx';
  return undefined;
}

function openPreviewWindow(file: WorkspaceFileContent | null, previewType?: string) {
  if (!file || !previewType) return;
  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (!win) return;
  if (previewType === 'html') {
    win.document.write(file.content);
    win.document.close();
    return;
  }
  win.document.write(`<pre>${escapeHtml(file.content)}</pre>`);
  win.document.close();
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

function Empty({ text, path, danger }: { text: string; path?: string; danger?: boolean }) {
  return (
    <div className="flex h-full items-center justify-center p-6 text-center">
      <div>
        <div className={`text-sm ${danger ? 'text-red-600' : 'text-muted-foreground'}`}>{text}</div>
        {path ? <div className="mt-2 break-all font-mono text-xs text-muted-foreground">{path}</div> : null}
      </div>
    </div>
  );
}
