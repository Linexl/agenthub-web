import { Braces, Code2, FileCode2, FileText, Hash, Maximize2, Save, ScrollText, TerminalSquare, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import diff from 'highlight.js/lib/languages/diff';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import markdown from 'highlight.js/lib/languages/markdown';
import plaintext from 'highlight.js/lib/languages/plaintext';
import python from 'highlight.js/lib/languages/python';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import type { WorkspaceFileContent } from '../../types';

hljs.registerLanguage('bash', bash);
hljs.registerLanguage('css', css);
hljs.registerLanguage('diff', diff);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('json', json);
hljs.registerLanguage('markdown', markdown);
hljs.registerLanguage('plaintext', plaintext);
hljs.registerLanguage('python', python);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('xml', xml);

type EditorState = {
  path?: string;
  content: string;
  originalContent: string;
  dirty: boolean;
  saving: boolean;
  loading: boolean;
  error?: string;
  file?: WorkspaceFileContent;
};

export function EditTab({
  editor,
  onContentChange,
  onSave,
}: {
  editor: EditorState;
  onContentChange: (content: string) => void;
  onSave: (content?: string) => void;
}) {
  const language = languageFromPath(editor.path);
  const highlightedHtml = useMemo(() => highlightCode(editor.content, language), [editor.content, language]);
  const lineCount = Math.max(1, editor.content.split(/\r\n|\r|\n/).length);
  const lineNumbers = useMemo(() => Array.from({ length: lineCount }, (_, index) => index + 1), [lineCount]);
  const lineNumberDigits = String(lineCount).length;
  const gutterWidth = `${lineNumberDigits + 2}ch`;
  const lineNumberWidth = `${lineNumberDigits}ch`;
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const gutterScrollRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const fullscreenSrcDoc = useMemo(
    () => fullscreenEditorHtml({
      content: editor.content,
      fileName: editor.file?.name || '',
      path: editor.path || '',
    }),
    [editor.content, editor.file?.name, editor.path],
  );

  function syncScroll(scrollTop: number, scrollLeft: number) {
    if (highlightRef.current) {
      highlightRef.current.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`;
    }
    if (gutterScrollRef.current) gutterScrollRef.current.scrollTop = scrollTop;
  }

  useEffect(() => {
    if (!fullscreenOpen) return;
    function onMessage(event: MessageEvent) {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as { type?: string; content?: string };
      if (data.type === 'agenthub.fullscreenEdit.close') {
        setFullscreenOpen(false);
        return;
      }
      if (typeof data.content !== 'string') return;
      if (data.type === 'agenthub.fullscreenEdit.apply') {
        onContentChange(data.content);
        return;
      }
      if (data.type === 'agenthub.fullscreenEdit.save') {
        onContentChange(data.content);
        onSave(data.content);
        setFullscreenOpen(false);
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [fullscreenOpen, onContentChange, onSave]);

  if (!editor.path) return <Empty text="请先在“文件”中选择要编辑的文件" />;
  if (editor.loading) return <Empty text="正在读取文件..." />;
  if (editor.error) return <Empty text={editor.error} danger />;
  if (!editor.file) return <Empty text="文件未加载" />;
  if (!editor.file.editable) {
    return <Empty text={editor.file.binary ? '二进制文件不可编辑' : '该文件超过大小限制，不可编辑'} path={editor.path} />;
  }
  const icon = iconForLanguage(language);
  const directoryPath = parentPath(editor.path);

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 px-4 pb-2 pt-1">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${icon.className}`}>
            <icon.Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{editor.file.name}</div>
            <div className="mt-0.5 truncate rounded-md bg-muted/60 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
              {directoryPath}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {editor.dirty ? (
            <span className="rounded-md bg-amber-100 px-2 py-1 text-xs text-amber-700">未保存</span>
          ) : null}
          <button
            type="button"
            onClick={() => setFullscreenOpen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            title="全屏编辑"
            aria-label="全屏编辑"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!editor.dirty || editor.saving}
            onClick={() => onSave()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-muted/60 px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            {editor.saving ? '保存中' : '保存'}
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 p-4">
        <div className="flex h-full min-h-0 overflow-hidden rounded-lg border border-slate-800 bg-[#0d1117] font-mono text-[12px] shadow-sm">
          <div
            ref={gutterScrollRef}
            className="code-editor-scrollbar shrink-0 overflow-hidden border-r border-slate-800/90 bg-[#111827] py-4 text-slate-600"
            style={{ width: gutterWidth }}
          >
            {lineNumbers.map((line) => (
              <div key={line} className="flex h-[1.55rem] justify-center leading-[1.55rem]">
                <span className="text-right" style={{ width: lineNumberWidth }}>
                  {line}
                </span>
              </div>
            ))}
          </div>
          <div
            className="code-editor relative min-w-0 flex-1 overflow-hidden"
          >
            <pre
              ref={highlightRef}
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 min-w-max whitespace-pre p-4 leading-[1.55rem] text-slate-300 will-change-transform"
            >
              <code dangerouslySetInnerHTML={{ __html: highlightedHtml || ' ' }} />
            </pre>
            <textarea
              value={editor.content}
              onChange={(event) => onContentChange(event.target.value)}
              onScroll={(event) => syncScroll(event.currentTarget.scrollTop, event.currentTarget.scrollLeft)}
              spellCheck={false}
              wrap="off"
              className="code-editor-scrollbar absolute inset-0 resize-none overflow-auto border-0 bg-transparent p-4 font-mono text-[12px] leading-[1.55rem] text-transparent caret-slate-100 outline-none selection:bg-blue-500/35"
            />
          </div>
        </div>
      </div>
      {fullscreenOpen ? (
        <div className="fixed inset-0 z-50 flex bg-black/55 p-4">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900">{editor.file.name}</div>
                <p className="truncate font-mono text-[11px] text-slate-400">{editor.path}</p>
              </div>
              <button
                type="button"
                onClick={() => setFullscreenOpen(false)}
                className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                aria-label="关闭编辑"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 bg-slate-50">
              <iframe
                ref={iframeRef}
                title="全屏编辑器"
                srcDoc={fullscreenSrcDoc}
                sandbox="allow-scripts"
                className="h-full w-full border-0 bg-white"
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function highlightCode(content: string, language: string) {
  try {
    if (hljs.getLanguage(language)) return hljs.highlight(content, { language, ignoreIllegals: true }).value;
  } catch {
    // Fall back to escaped plaintext below.
  }
  return escapeHtml(content);
}

function languageFromPath(path?: string) {
  const extension = path?.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    css: 'css',
    diff: 'diff',
    htm: 'xml',
    html: 'xml',
    js: 'javascript',
    json: 'json',
    jsx: 'javascript',
    md: 'markdown',
    markdown: 'markdown',
    mjs: 'javascript',
    py: 'python',
    sh: 'bash',
    ts: 'typescript',
    tsx: 'typescript',
    txt: 'plaintext',
    xml: 'xml',
  };
  return map[extension] || 'plaintext';
}

function parentPath(path?: string) {
  if (!path) return '/';
  const normalized = path.replace(/\\/g, '/');
  const index = normalized.lastIndexOf('/');
  if (index <= 0) return '/';
  return `/${normalized.slice(0, index).replace(/^\/+/, '')}`;
}

function iconForLanguage(language: string) {
  const icons = {
    bash: { Icon: TerminalSquare, className: 'bg-slate-900 text-slate-100' },
    css: { Icon: Hash, className: 'bg-sky-100 text-sky-700' },
    diff: { Icon: ScrollText, className: 'bg-emerald-100 text-emerald-700' },
    javascript: { Icon: Braces, className: 'bg-amber-100 text-amber-700' },
    json: { Icon: Braces, className: 'bg-violet-100 text-violet-700' },
    markdown: { Icon: FileText, className: 'bg-blue-100 text-blue-700' },
    python: { Icon: Code2, className: 'bg-yellow-100 text-yellow-700' },
    typescript: { Icon: Braces, className: 'bg-blue-100 text-blue-700' },
    xml: { Icon: FileCode2, className: 'bg-orange-100 text-orange-700' },
  } as const;
  return icons[language as keyof typeof icons] || { Icon: FileCode2, className: 'bg-slate-100 text-slate-700' };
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

function fullscreenEditorHtml({ content, fileName, path }: { content: string; fileName: string; path: string }) {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; height: 100vh; background: #f8fafc; color: #0f172a; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    .shell { display: flex; height: 100vh; flex-direction: column; }
    .bar { display: flex; align-items: center; justify-content: space-between; gap: 16px; height: 48px; padding: 0 14px; border-bottom: 1px solid #e2e8f0; background: #fff; }
    .title { min-width: 0; }
    .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 650; color: #0f172a; }
    .path { margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; color: #94a3b8; }
    .actions { display: flex; gap: 8px; }
    button { height: 30px; border: 1px solid #e2e8f0; border-radius: 6px; background: #fff; color: #64748b; padding: 0 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    button:hover { background: #f1f5f9; color: #0f172a; }
    .save { border-color: #bfdbfe; color: #2563eb; }
    textarea { flex: 1; width: 100%; min-height: 0; resize: none; border: 0; outline: none; background: #0d1117; color: #e5e7eb; padding: 18px; font: 13px/1.65 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; tab-size: 2; }
  </style>
</head>
<body>
  <div class="shell">
    <div class="bar">
      <div class="title">
        <div class="name">${escapeHtml(fileName)}</div>
        <div class="path">${escapeHtml(path)}</div>
      </div>
      <div class="actions">
        <button id="apply">应用</button>
        <button id="save" class="save">保存</button>
        <button id="close">关闭</button>
      </div>
    </div>
    <textarea id="editor" spellcheck="false">${escapeHtml(content)}</textarea>
  </div>
  <script>
    const editor = document.getElementById('editor');
    const send = (type) => parent.postMessage({ type, content: editor.value }, '*');
    document.getElementById('apply').addEventListener('click', () => send('agenthub.fullscreenEdit.apply'));
    document.getElementById('save').addEventListener('click', () => send('agenthub.fullscreenEdit.save'));
    document.getElementById('close').addEventListener('click', () => parent.postMessage({ type: 'agenthub.fullscreenEdit.close' }, '*'));
    editor.focus();
  </script>
</body>
</html>`;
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
