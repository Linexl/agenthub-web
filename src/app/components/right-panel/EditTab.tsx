import { Braces, Code2, FileCode2, FileText, Hash, Save, ScrollText, TerminalSquare } from 'lucide-react';
import { useMemo, useRef } from 'react';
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
  onSave: () => void;
}) {
  const language = languageFromPath(editor.path);
  const highlightedHtml = useMemo(() => highlightCode(editor.content, language), [editor.content, language]);
  const lineCount = Math.max(1, editor.content.split(/\r\n|\r|\n/).length);
  const lineNumbers = useMemo(() => Array.from({ length: lineCount }, (_, index) => index + 1), [lineCount]);
  const gutterWidth = `${Math.max(2.25, String(lineCount).length * 0.62 + 1.5)}rem`;
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const gutterScrollRef = useRef<HTMLDivElement | null>(null);

  function syncScroll(scrollTop: number, scrollLeft: number) {
    if (highlightRef.current) {
      highlightRef.current.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`;
    }
    if (gutterScrollRef.current) gutterScrollRef.current.scrollTop = scrollTop;
  }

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
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
        <div className="flex min-w-0 items-center gap-2">
          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${icon.className}`}>
            <icon.Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{editor.file.name}</div>
            <div className="truncate font-mono text-[11px] text-muted-foreground">{directoryPath}</div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className={`text-xs ${editor.dirty ? 'text-amber-600' : 'text-muted-foreground'}`}>
            {editor.dirty ? '未保存' : '已保存'}
          </span>
          <button
            type="button"
            disabled={!editor.dirty || editor.saving}
            onClick={onSave}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-500 px-3 text-xs font-medium text-white transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-45"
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
            className="code-editor-scrollbar shrink-0 overflow-hidden border-r border-slate-800/90 bg-[#111827] py-4 text-right text-slate-600"
            style={{ width: gutterWidth }}
          >
            {lineNumbers.map((line) => (
              <div key={line} className="h-[1.55rem] px-3 leading-[1.55rem]">
                {line}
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
