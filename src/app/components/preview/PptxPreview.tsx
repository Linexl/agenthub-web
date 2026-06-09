import { useEffect, useRef, useState } from 'react';

type PptxPreviewProps = {
  src: string;
  mode?: 'list' | 'slide';
  height?: number | string;
};

export function PptxPreview({ src, mode = 'list', height = '100%' }: PptxPreviewProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !src) return undefined;

    let cancelled = false;
    let previewer: { preview(file: ArrayBuffer): Promise<unknown>; destroy(): void } | null = null;
    const abortController = new AbortController();

    setLoading(true);
    setError('');
    wrapper.innerHTML = '';

    Promise.all([
      import('pptx-preview'),
      fetch(src, { signal: abortController.signal }).then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      }),
    ])
      .then(([pptxPreview, buffer]) => {
        if (cancelled || !wrapperRef.current) return;
        const width = Math.max(320, Math.floor(wrapperRef.current.clientWidth || 960));
        const slideHeight = Math.round(width * 9 / 16);
        previewer = pptxPreview.init(wrapperRef.current, { width, height: slideHeight, mode });
        return previewer.preview(buffer);
      })
      .catch((renderError) => {
        if (cancelled || abortController.signal.aborted) return;
        setError(renderError instanceof Error ? renderError.message : 'PPTX 预览失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      abortController.abort();
      previewer?.destroy();
      wrapper.innerHTML = '';
    };
  }, [mode, src]);

  return (
    <div className="relative h-full w-full overflow-auto bg-slate-100" style={{ height }}>
      {loading ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          正在渲染 PPTX...
        </div>
      ) : null}
      {error ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-50 p-6 text-center">
          <div>
            <div className="text-sm font-medium text-red-700">PPTX 预览失败</div>
            <p className="mt-2 text-xs text-slate-500">{error}</p>
          </div>
        </div>
      ) : null}
      <div
        ref={wrapperRef}
        className="mx-auto min-h-full w-full [&_.pptx-preview-wrapper]:mx-auto"
      />
    </div>
  );
}
