import { ReactNode, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';

export function MarkdownMessage({ content }: { content: string }) {
  return (
    <div className="agent-markdown px-4 py-3 text-sm leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
          pre: ({ children }) => (
            <CodeBlock code={nodeToText(children)} language={nodeToLanguage(children)}>
              {children}
            </CodeBlock>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function CodeBlock({
  code,
  language,
  children,
}: {
  code: string;
  language?: string;
  children: ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="group/code my-4 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 shadow-sm">
      <div className={`flex items-center border-b border-slate-200 bg-white/80 px-3 py-2 ${language ? 'justify-between' : 'justify-end'}`}>
        {language ? (
          <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
            {language}
          </span>
        ) : null}
        <button
          type="button"
          onClick={copyCode}
          className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre className="overflow-auto p-4 text-[12px] leading-[1.65]">
        {children}
      </pre>
    </div>
  );
}

function nodeToText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeToText).join('');
  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return nodeToText(props?.children);
  }
  return '';
}

function nodeToLanguage(node: ReactNode): string | undefined {
  if (Array.isArray(node)) {
    for (const item of node) {
      const language = nodeToLanguage(item);
      if (language) return language;
    }
    return undefined;
  }

  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { className?: string; children?: ReactNode } }).props;
    const match = props?.className?.match(/language-([\w-]+)/);
    if (match?.[1]) return match[1];
    return nodeToLanguage(props?.children);
  }

  return undefined;
}
