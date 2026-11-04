import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { API_BASE } from '../constants';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const PDF_CMAP_URL = '/pdfjs/cmaps/';
const PDF_FONT_URL = '/pdfjs/standard_fonts/';
const PDF_WASM_URL = '/pdfjs/wasm/';
const MIN_SCALE = 0.25;
const MAX_SCALE = 4;

interface PdfPreviewProps {
  workspaceId: string | null;
  filePath: string;
}

interface PdfPageProps {
  doc: PDFDocumentProxy;
  pageIndex: number;
  scale: number;
  baseWidth: number;
  baseHeight: number;
  scrollRootRef: RefObject<HTMLDivElement>;
}

const PdfPage = memo(function PdfPage({
  doc,
  pageIndex,
  scale,
  baseWidth,
  baseHeight,
  scrollRootRef
}: PdfPageProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries[0]?.isIntersecting ?? false),
      { root: scrollRootRef.current, rootMargin: '600px 0px', threshold: 0 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [scrollRootRef]);

  useEffect(() => {
    if (!visible || !doc) return;
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    const renderPage = async () => {
      try {
        const page = await doc.getPage(pageIndex);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        const transform: [number, number, number, number, number, number] | undefined =
          dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined;
        renderTask = page.render({ canvas, viewport, transform });
        await renderTask.promise;
      } catch (renderError) {
        const renderErrorName = (renderError as { name?: string })?.name;
        if (!cancelled && renderErrorName !== 'RenderingCancelledException') {
          console.error('Failed to render PDF page:', renderError);
        }
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [doc, pageIndex, scale, visible]);

  return (
    <div
      ref={wrapperRef}
      className="pdf-page"
      data-pdf-page={pageIndex}
      style={{ width: `${baseWidth * scale}px`, height: `${baseHeight * scale}px` }}
    >
      <canvas ref={canvasRef} />
    </div>
  );
});

export function PdfPreview({ workspaceId, filePath }: PdfPreviewProps) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageSizes, setPageSizes] = useState<Array<{ width: number; height: number }> | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.25);
  const [fitWidth, setFitWidth] = useState(true);
  const [containerWidth, setContainerWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const url = workspaceId
    ? `${API_BASE}/api/pdf?workspaceId=${encodeURIComponent(workspaceId)}&path=${encodeURIComponent(filePath)}`
    : '';

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDoc(null);
    setPageSizes(null);
    setNumPages(0);
    setPageNumber(1);

    const loadingTask = pdfjsLib.getDocument({
      url,
      withCredentials: true,
      cMapUrl: PDF_CMAP_URL,
      cMapPacked: true,
      standardFontDataUrl: PDF_FONT_URL,
      wasmUrl: PDF_WASM_URL
    });

    loadingTask.promise
      .then((loadedDoc) => {
        if (cancelled) return;
        setDoc(loadedDoc);
        setNumPages(loadedDoc.numPages);
        setLoading(false);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        console.error('Failed to load PDF:', loadError);
        const isPasswordError = (loadError as { name?: string })?.name === 'PasswordException';
        setError(isPasswordError ? '此 PDF 需要密码，暂不支持预览' : 'PDF 加载失败');
        setLoading(false);
      });

    return () => {
      cancelled = true;
      void loadingTask.destroy();
    };
  }, [url]);

  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    setPageSizes(null);

    const preparePageSizes = async () => {
      const sizes: Array<{ width: number; height: number }> = [];
      for (let index = 1; index <= doc.numPages; index++) {
        const page = await doc.getPage(index);
        if (cancelled) return;
        const viewport = page.getViewport({ scale: 1 });
        sizes.push({ width: viewport.width, height: viewport.height });
      }
      if (!cancelled) {
        setPageSizes(sizes);
      }
    };

    void preparePageSizes();

    return () => {
      cancelled = true;
    };
  }, [doc]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      setContainerWidth(entries[0]?.contentRect.width ?? element.clientWidth);
    });
    observer.observe(element);
    setContainerWidth(element.clientWidth);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container || !pageSizes) return;
    const visiblePages = new Set<number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const page = Number((entry.target as HTMLElement).dataset.pdfPage);
          if (entry.isIntersecting) {
            visiblePages.add(page);
          } else {
            visiblePages.delete(page);
          }
        }
        if (visiblePages.size > 0) {
          setPageNumber(Math.min(...visiblePages));
        }
      },
      { root: container, rootMargin: '0px 0px -60% 0px', threshold: 0 }
    );
    container.querySelectorAll<HTMLElement>('[data-pdf-page]').forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [pageSizes]);

  const baseWidth = pageSizes?.[0]?.width ?? 612;
  const fitScale =
    containerWidth > 0
      ? Math.min(MAX_SCALE, Math.max(MIN_SCALE, (containerWidth - 40) / baseWidth))
      : 1;
  const effectiveScale = fitWidth ? fitScale : scale;

  const goToPage = (nextPage: number) => {
    if (!doc) return;
    const clamped = Math.min(Math.max(1, nextPage), numPages);
    setPageNumber(clamped);
    const element = scrollRef.current?.querySelector<HTMLElement>(`[data-pdf-page="${clamped}"]`);
    element?.scrollIntoView({ block: 'start' });
  };

  const zoom = (delta: number) => {
    if (!doc) return;
    setFitWidth(false);
    setScale(Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number((effectiveScale + delta).toFixed(2)))));
  };

  const buttonClass =
    'border border-border bg-transparent text-ink px-2.5 py-1 text-xs rounded-[2px] cursor-pointer hover:bg-list-hover disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <div className="pdf-viewer">
      <div className="pdf-toolbar">
        <button
          type="button"
          className={buttonClass}
          onClick={() => goToPage(pageNumber - 1)}
          disabled={!doc || pageNumber <= 1}
        >
          上一页
        </button>
        <span className="pdf-page-indicator">
          {doc ? `第 ${pageNumber} / ${numPages} 页` : 'PDF'}
        </span>
        <button
          type="button"
          className={buttonClass}
          onClick={() => goToPage(pageNumber + 1)}
          disabled={!doc || pageNumber >= numPages}
        >
          下一页
        </button>
        <div className="pdf-toolbar-spacer" />
        <button type="button" className={buttonClass} onClick={() => zoom(-0.25)} disabled={!doc}>
          −
        </button>
        <span className="pdf-zoom-indicator">{Math.round(effectiveScale * 100)}%</span>
        <button type="button" className={buttonClass} onClick={() => zoom(0.25)} disabled={!doc}>
          +
        </button>
        <button
          type="button"
          className={fitWidth ? `${buttonClass} pdf-fit-width-active` : buttonClass}
          onClick={() => setFitWidth(true)}
          disabled={!doc}
        >
          适应宽度
        </button>
      </div>
      <div className="pdf-scroll" ref={scrollRef}>
        {doc && pageSizes && !loading && !error && (
          <div className="pdf-pages">
            {pageSizes.map((size, index) => (
              <PdfPage
                key={`${url}-${index}`}
                doc={doc}
                pageIndex={index + 1}
                scale={effectiveScale}
                baseWidth={size.width}
                baseHeight={size.height}
                scrollRootRef={scrollRef}
              />
            ))}
          </div>
        )}
        {!error && (loading || !pageSizes) && (
          <div className="pdf-state">{loading ? '正在加载 PDF…' : '正在准备页面…'}</div>
        )}
        {error && <div className="pdf-state pdf-state-error">{error}</div>}
      </div>
    </div>
  );
}
