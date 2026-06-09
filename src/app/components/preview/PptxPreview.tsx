import { useEffect, useLayoutEffect, useRef, useState } from 'react';

type PptxPreviewProps = {
  src: string;
  mode?: 'list' | 'slide';
  height?: number | string;
};

export function PptxPreview({ src, mode = 'list', height = '100%' }: PptxPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const successfulRenderKeyRef = useRef('');
  const [pptxBuffer, setPptxBuffer] = useState<ArrayBuffer | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    function updateViewport() {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      setViewport((current) => {
        const width = Math.floor(rect.width);
        const nextHeight = Math.floor(rect.height);
        if (current.width === width && current.height === nextHeight) return current;
        return { width, height: nextHeight };
      });
    }

    updateViewport();
    const observer = new ResizeObserver(updateViewport);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!src) {
      setPptxBuffer(null);
      return undefined;
    }

    let cancelled = false;
    const abortController = new AbortController();

    successfulRenderKeyRef.current = '';
    setPptxBuffer(null);
    setLoading(true);
    setError('');

    fetch(src, { signal: abortController.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      })
      .then((buffer) => {
        if (!cancelled) setPptxBuffer(buffer);
      })
      .catch((fetchError) => {
        if (cancelled || abortController.signal.aborted) return;
        setError(fetchError instanceof Error ? fetchError.message : 'PPTX 文件读取失败');
        setLoading(false);
      });

    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [src]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !src || !pptxBuffer || viewport.width < 80 || viewport.height < 80) return undefined;

    let cancelled = false;
    let previewer: { preview(file: ArrayBuffer): Promise<unknown>; destroy(): void } | null = null;
    const renderKey = `${src}::${mode}::${viewport.width}`;
    if (successfulRenderKeyRef.current === renderKey && wrapper.childElementCount > 0) return undefined;

    setLoading(true);
    setError('');
    wrapper.innerHTML = '';

    import('pptx-preview')
      .then((pptxPreview) => {
        if (cancelled || !wrapperRef.current) return;
        const width = Math.max(320, viewport.width);
        const viewHeight = Math.max(240, viewport.height);
        previewer = pptxPreview.init(wrapperRef.current, { width, height: viewHeight, mode });
        return previewer.preview(pptxBuffer.slice(0)).then(() => {
          if (!cancelled) {
            successfulRenderKeyRef.current = renderKey;
            normalizeRenderedPptx(wrapperRef.current);
          }
        });
      })
      .catch((renderError) => {
        if (cancelled) return;
        successfulRenderKeyRef.current = '';
        setError(renderError instanceof Error ? renderError.message : 'PPTX 预览失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      previewer?.destroy();
      if (successfulRenderKeyRef.current !== renderKey) wrapper.innerHTML = '';
    };
  }, [mode, pptxBuffer, src, viewport.height, viewport.width]);

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-auto bg-white" style={{ height }}>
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
        className="mx-auto min-h-full w-full [&_.pptx-preview-slide-wrapper]:shadow-sm [&_.pptx-preview-wrapper]:!bg-white [&_.pptx-preview-wrapper]:mx-auto"
      />
    </div>
  );
}

function normalizeRenderedPptx(root: HTMLDivElement | null) {
  if (!root) return;
  const previewWrapper = root.querySelector<HTMLElement>('.pptx-preview-wrapper');
  if (previewWrapper) {
    previewWrapper.style.setProperty('background', '#fff', 'important');
    previewWrapper.style.removeProperty('height');
    previewWrapper.style.setProperty('min-height', '100%');
  }
  root.querySelectorAll<HTMLElement>('.pptx-preview-slide-wrapper').forEach((slide) => {
    slide.style.setProperty('box-shadow', '0 1px 4px rgba(15, 23, 42, 0.16)');
  });
}
