import type { RefObject } from 'react';
import { X } from 'lucide-react';

export function FullscreenCodeModal({
  iframeRef,
  title,
  path,
  iframeTitle,
  srcDoc,
  onClose,
}: {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  title: string;
  path: string;
  iframeTitle: string;
  srcDoc: string;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex bg-black/55 p-4">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900">{title}</div>
            <p className="truncate font-mono text-[11px] text-slate-400">{path}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label="关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 bg-slate-50">
          <iframe
            ref={iframeRef}
            title={iframeTitle}
            srcDoc={srcDoc}
            sandbox="allow-scripts"
            className="h-full w-full border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );
}
