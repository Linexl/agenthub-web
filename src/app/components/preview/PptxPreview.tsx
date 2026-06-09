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
  const renderingRef = useRef(false);
  const [pptxBuffer, setPptxBuffer] = useState<ArrayBuffer | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    function updateViewport() {
      if (!container) return;
      if (renderingRef.current || successfulRenderKeyRef.current) return;
      const rect = container.getBoundingClientRect();
      const contentWidth = container.clientWidth || rect.width;
      const contentHeight = container.clientHeight || rect.height;
      setViewport((current) => {
        const width = Math.max(0, Math.floor(contentWidth) - 16);
        const nextHeight = Math.floor(contentHeight);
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
    renderingRef.current = false;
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

    renderingRef.current = true;
    setLoading(true);
    setError('');
    wrapper.innerHTML = '';

    import('pptx-preview')
      .then((pptxPreview) => {
        if (cancelled || !wrapperRef.current) return;
        const width = Math.max(240, viewport.width);
        const viewHeight = Math.max(240, viewport.height);
        previewer = pptxPreview.init(wrapperRef.current, { width, height: viewHeight, mode });
        return previewer.preview(pptxBuffer.slice(0)).then(() => {
          if (!cancelled) {
            const rendered = normalizeRenderedPptx(wrapperRef.current);
            if (!rendered) {
              throw new Error('PPTX 已读取，但未生成可见幻灯片内容');
            }
            successfulRenderKeyRef.current = renderKey;
          }
        });
      })
      .catch((renderError) => {
        if (cancelled) return;
        renderFallbackPreview(pptxBuffer, wrapper, viewport.width)
          .then((rendered) => {
            if (cancelled) return;
            if (rendered) {
              successfulRenderKeyRef.current = renderKey;
              setError('');
              return;
            }
            successfulRenderKeyRef.current = '';
            setError(renderError instanceof Error ? renderError.message : 'PPTX 预览失败');
          })
          .catch((fallbackError) => {
            if (cancelled) return;
            successfulRenderKeyRef.current = '';
            setError(fallbackError instanceof Error ? fallbackError.message : 'PPTX 预览失败');
          });
      })
      .finally(() => {
        if (!cancelled) {
          renderingRef.current = false;
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      renderingRef.current = false;
      previewer?.destroy();
      if (successfulRenderKeyRef.current !== renderKey) wrapper.innerHTML = '';
    };
  }, [mode, pptxBuffer, src, viewport.width]);

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-y-auto overflow-x-hidden bg-white" style={{ height }}>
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
        className="mx-auto min-h-full w-full max-w-full pb-6 [&_.pptx-preview-slide-wrapper]:max-w-full [&_.pptx-preview-slide-wrapper]:shadow-sm [&_.pptx-preview-wrapper]:!bg-white [&_.pptx-preview-wrapper]:mx-auto [&_.pptx-preview-wrapper]:max-w-full"
      />
    </div>
  );
}

function normalizeRenderedPptx(root: HTMLDivElement | null) {
  if (!root) return false;
  const previewWrapper = root.querySelector<HTMLElement>('.pptx-preview-wrapper');
  if (previewWrapper) {
    previewWrapper.style.setProperty('background', '#fff', 'important');
    previewWrapper.style.removeProperty('height');
    previewWrapper.style.setProperty('min-height', '100%');
    previewWrapper.style.setProperty('max-width', '100%');
    previewWrapper.style.setProperty('overflow-x', 'hidden');
    previewWrapper.style.setProperty('padding-bottom', '24px');
    previewWrapper.style.setProperty('box-sizing', 'border-box');
  }
  root.querySelectorAll<HTMLElement>('.pptx-preview-slide-wrapper').forEach((slide) => {
    slide.style.setProperty('box-shadow', '0 1px 4px rgba(15, 23, 42, 0.16)');
    slide.style.setProperty('max-width', '100%');
  });
  return root.querySelectorAll('.pptx-preview-slide-wrapper').length > 0 && root.textContent?.trim();
}

async function renderFallbackPreview(buffer: ArrayBuffer, root: HTMLDivElement, width: number) {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(buffer.slice(0));
  const presentationXml = await zip.file('ppt/presentation.xml')?.async('text');
  const slideSize = parseSlideSize(presentationXml || '');
  const slidePaths = Object.keys(zip.files)
    .filter((path) => /^ppt\/slides\/slide\d+\.xml$/i.test(path))
    .sort((left, right) => slideNumber(left) - slideNumber(right));
  if (!slidePaths.length) return false;

  const scale = Math.max(240, width) / slideSize.width;
  const slideWidth = Math.round(slideSize.width * scale);
  const slideHeight = Math.round(slideSize.height * scale);
  const wrapper = document.createElement('div');
  wrapper.className = 'pptx-preview-wrapper pptx-preview-fallback';
  wrapper.style.width = `${slideWidth}px`;
  wrapper.style.minHeight = '100%';
  wrapper.style.margin = '0 auto';
  wrapper.style.background = '#fff';
  wrapper.style.paddingBottom = '24px';
  wrapper.style.boxSizing = 'border-box';

  for (const path of slidePaths) {
    const xml = await zip.file(path)?.async('text');
    if (!xml) continue;
    const slide = document.createElement('div');
    slide.className = 'pptx-preview-slide-wrapper';
    slide.style.position = 'relative';
    slide.style.width = `${slideWidth}px`;
    slide.style.height = `${slideHeight}px`;
    slide.style.margin = '0 auto 10px';
    slide.style.overflow = 'hidden';
    slide.style.background = '#fff';
    slide.style.boxShadow = '0 1px 4px rgba(15, 23, 42, 0.16)';
    slide.style.border = '1px solid rgba(148, 163, 184, 0.22)';
    renderFallbackShapes(xml, slide, scale);
    wrapper.append(slide);
  }

  root.innerHTML = '';
  root.append(wrapper);
  return Boolean(root.textContent?.trim());
}

function renderFallbackShapes(xml: string, slide: HTMLElement, scale: number) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  doc.querySelectorAll('sp').forEach((shape) => {
    const text = Array.from(shape.querySelectorAll('t')).map((node) => node.textContent || '').join('');
    if (!text.trim()) return;
    const off = shape.querySelector('xfrm > off');
    const ext = shape.querySelector('xfrm > ext');
    const element = document.createElement('div');
    element.textContent = decodeXmlText(text);
    element.style.position = 'absolute';
    element.style.left = `${emuToPx(off?.getAttribute('x')) * scale}px`;
    element.style.top = `${emuToPx(off?.getAttribute('y')) * scale}px`;
    element.style.width = `${emuToPx(ext?.getAttribute('cx')) * scale}px`;
    element.style.height = `${emuToPx(ext?.getAttribute('cy')) * scale}px`;
    element.style.display = 'flex';
    element.style.alignItems = verticalAlign(shape);
    element.style.justifyContent = horizontalAlign(shape);
    element.style.whiteSpace = 'pre-wrap';
    element.style.overflow = 'hidden';
    element.style.fontFamily = 'Arial, sans-serif';
    element.style.fontSize = `${fontSize(shape) * scale}px`;
    element.style.fontWeight = shape.querySelector('rPr[b="1"]') ? '700' : '400';
    element.style.color = `#${shape.querySelector('srgbClr')?.getAttribute('val') || '111827'}`;
    element.style.lineHeight = '1.2';
    slide.append(element);
  });
}

function parseSlideSize(xml: string) {
  const size = new DOMParser().parseFromString(xml, 'application/xml').querySelector('sldSz');
  return {
    width: emuToPx(size?.getAttribute('cx')) || 960,
    height: emuToPx(size?.getAttribute('cy')) || 540,
  };
}

function slideNumber(path: string) {
  return Number(path.match(/slide(\d+)\.xml/i)?.[1] || 0);
}

function emuToPx(value?: string | null) {
  return Number(value || 0) / 9525;
}

function fontSize(shape: Element) {
  const value = shape.querySelector('rPr[sz]')?.getAttribute('sz');
  return Number(value || 1800) / 100;
}

function verticalAlign(shape: Element) {
  const anchor = shape.querySelector('bodyPr')?.getAttribute('anchor');
  if (anchor === 'ctr') return 'center';
  if (anchor === 'b') return 'flex-end';
  return 'flex-start';
}

function horizontalAlign(shape: Element) {
  const align = shape.querySelector('pPr')?.getAttribute('algn');
  if (align === 'ctr') return 'center';
  if (align === 'r') return 'flex-end';
  return 'flex-start';
}

function decodeXmlText(text: string) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}
