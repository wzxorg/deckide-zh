import { useEffect, useRef, useState } from 'react';
import { pdfjsLib } from '../pdfjsGlobal';
import {
  EventBus,
  FindState,
  LinkTarget,
  PDFFindController,
  PDFLinkService,
  PDFViewer
} from 'pdfjs-dist/legacy/web/pdf_viewer.mjs';
import 'pdfjs-dist/legacy/web/pdf_viewer.css';
import '../pdfViewerTheme.css';
import PdfWorker from '../pdfWorkerEntry?worker';
import { API_BASE } from '../constants';

const PDF_CMAP_URL = '/pdfjs/cmaps/';
const PDF_FONT_URL = '/pdfjs/standard_fonts/';
const PDF_WASM_URL = '/pdfjs/wasm/';
const MIN_SCALE = 0.25;
const MAX_SCALE = 4;

interface PdfPreviewProps {
  workspaceId: string | null;
  filePath: string;
}

interface FindMatches {
  current: number;
  total: number;
}

export function PdfPreview({ workspaceId, filePath }: PdfPreviewProps) {
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [scalePercent, setScalePercent] = useState(100);
  const [scalePreset, setScalePreset] = useState<string | null>('page-width');
  const [rotation, setRotation] = useState(0);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<FindMatches | null>(null);
  const [searchPending, setSearchPending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const viewerContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const viewerRef = useRef<PDFViewer | null>(null);
  const eventBusRef = useRef<EventBus | null>(null);

  const url = workspaceId
    ? `${API_BASE}/api/pdf?workspaceId=${encodeURIComponent(workspaceId)}&path=${encodeURIComponent(filePath)}`
    : '';
  const downloadName = filePath.split(/[\\/]/).pop() || 'document.pdf';

  useEffect(() => {
    const container = scrollRef.current;
    const viewerElement = viewerContainerRef.current;
    if (!url || !container || !viewerElement) return undefined;

    let cancelled = false;
    let resizeTimer: number | undefined;

    setLoading(true);
    setReady(false);
    setError(null);
    setNumPages(0);
    setPageNumber(1);
    setPageInput('1');
    setScalePercent(100);
    setScalePreset('page-width');
    setRotation(0);
    setQuery('');
    setMatches(null);
    setSearchPending(false);
    viewerRef.current = null;
    eventBusRef.current = null;

    const workerPort = new PdfWorker();
    const pdfWorker = pdfjsLib.PDFWorker.create({ port: workerPort });
    const loadingTask = pdfjsLib.getDocument({
      url,
      withCredentials: true,
      cMapUrl: PDF_CMAP_URL,
      cMapPacked: true,
      standardFontDataUrl: PDF_FONT_URL,
      wasmUrl: PDF_WASM_URL,
      worker: pdfWorker
    });

    const resizeObserver = new ResizeObserver(() => {
      if (resizeTimer) {
        window.clearTimeout(resizeTimer);
      }
      resizeTimer = window.setTimeout(() => {
        const viewer = viewerRef.current;
        if (!viewer || cancelled) return;
        const scaleValue = viewer.currentScaleValue;
        if (scaleValue && Number.isNaN(Number(scaleValue))) {
          viewer.currentScaleValue = scaleValue;
        }
      }, 100);
    });
    resizeObserver.observe(container);

    loadingTask.promise
      .then((loadedDoc) => {
        if (cancelled) return;

        const eventBus = new EventBus();
        const linkService = new PDFLinkService({
          eventBus,
          externalLinkTarget: LinkTarget.BLANK,
          externalLinkRel: 'noopener noreferrer'
        });
        const findController = new PDFFindController({ eventBus, linkService });

        try {
          const pdfViewer = new PDFViewer({
            container,
            viewer: viewerElement,
            eventBus,
            linkService,
            findController
          });

          viewerRef.current = pdfViewer;
          eventBusRef.current = eventBus;

          eventBus.on('pagesinit', () => {
            if (cancelled) return;
            setReady(true);
            setLoading(false);
            setNumPages(pdfViewer.pagesCount);
            pdfViewer.currentScaleValue = 'page-width';
          });
          eventBus.on('pagechanging', (event: { pageNumber: number }) => {
            if (cancelled) return;
            setPageNumber(event.pageNumber);
            setPageInput(String(event.pageNumber));
          });
          eventBus.on('scalechanging', (event: { scale: number; presetValue?: string }) => {
            if (cancelled) return;
            setScalePercent(Math.round(event.scale * 100));
            setScalePreset(typeof event.presetValue === 'string' ? event.presetValue : null);
          });
          eventBus.on('rotationchanging', (event: { pagesRotation: number }) => {
            if (cancelled) return;
            setRotation(event.pagesRotation);
          });
          eventBus.on('updatefindmatchescount', (event: { matchesCount?: FindMatches }) => {
            if (cancelled) return;
            setMatches(event.matchesCount ?? null);
            setSearchPending(false);
          });
          eventBus.on('updatefindcontrolstate', (event: { state: number; matchesCount?: FindMatches }) => {
            if (cancelled) return;
            setMatches(event.matchesCount ?? null);
            setSearchPending(event.state === FindState.PENDING);
          });

          linkService.setViewer(pdfViewer);
          linkService.setDocument(loadedDoc);
          pdfViewer.setDocument(loadedDoc);
          setNumPages(loadedDoc.numPages);
          setLoading(false);
        } catch (viewerError) {
          console.error('Failed to open PDF viewer:', viewerError);
          if (!cancelled) {
            setError('PDF 加载失败');
            setLoading(false);
          }
        }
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
      resizeObserver.disconnect();
      if (resizeTimer) {
        window.clearTimeout(resizeTimer);
      }
      const viewer = viewerRef.current;
      viewerRef.current = null;
      eventBusRef.current = null;
      if (viewer) {
        try {
          viewer.setDocument(null);
          viewer.cleanup();
        } catch {
          // ignore viewer teardown errors
        }
      }
      viewerElement.replaceChildren();
      void loadingTask.destroy();
      try {
        pdfWorker.destroy();
      } catch {
        // ignore worker cleanup errors
      }
      workerPort.terminate();
    };
  }, [url]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        !event.altKey &&
        event.key.toLowerCase() === 'f'
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const goToPage = (target: number) => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const total = numPages || viewer.pagesCount || 1;
    viewer.currentPageNumber = Math.min(Math.max(1, target), total);
  };

  const commitPageInput = () => {
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isNaN(parsed)) {
      setPageInput(String(pageNumber));
      return;
    }
    goToPage(parsed);
    setPageInput(String(Math.min(Math.max(1, parsed), numPages || parsed)));
  };

  const stepZoom = (delta: number) => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const nextScale = Math.min(
      MAX_SCALE,
      Math.max(MIN_SCALE, Number((viewer.currentScale + delta).toFixed(2)))
    );
    viewer.currentScaleValue = String(nextScale);
  };

  const applyPreset = (preset: 'page-width' | 'page-fit') => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    viewer.currentScaleValue = preset;
  };

  const rotate = () => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    viewer.pagesRotation = (viewer.pagesRotation + 90) % 360;
  };

  const sendFind = (value: string, findPrevious: boolean, again: boolean) => {
    eventBusRef.current?.dispatch('find', {
      source: null,
      type: again ? 'again' : '',
      query: value,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious,
      matchDiacritics: false
    });
  };

  const handleSearchChange = (value: string) => {
    setQuery(value);
    if (!value) {
      eventBusRef.current?.dispatch('findbarclose', { source: null });
      setMatches(null);
      setSearchPending(false);
      return;
    }
    setSearchPending(true);
    sendFind(value, false, false);
  };

  const findNext = (previous: boolean) => {
    if (!query) return;
    setSearchPending(true);
    sendFind(query, previous, true);
  };

  const matchLabel = !query
    ? ''
    : searchPending
      ? '…'
      : matches
        ? `${matches.current}/${matches.total}`
        : '0/0';

  const buttonClass =
    'border border-border bg-transparent text-ink px-2.5 py-1 text-xs rounded-[2px] cursor-pointer hover:bg-list-hover disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <div className="pdf-viewer">
      <div className="pdf-toolbar">
        <button
          type="button"
          className={buttonClass}
          onClick={() => goToPage(pageNumber - 1)}
          disabled={!ready || pageNumber <= 1}
        >
          上一页
        </button>
        <input
          type="text"
          inputMode="numeric"
          className="pdf-page-input"
          aria-label="页码"
          value={pageInput}
          disabled={!ready}
          onChange={(event) => setPageInput(event.target.value.replace(/\D/g, ''))}
          onBlur={commitPageInput}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commitPageInput();
            }
          }}
        />
        <span className="pdf-page-indicator">/ {numPages || '—'} 页</span>
        <button
          type="button"
          className={buttonClass}
          onClick={() => goToPage(pageNumber + 1)}
          disabled={!ready || pageNumber >= numPages}
        >
          下一页
        </button>
        <div className="pdf-toolbar-spacer" />
        <div className="pdf-search">
          <input
            ref={searchInputRef}
            type="text"
            className="pdf-search-input"
            placeholder="在 PDF 中查找"
            aria-label="在 PDF 中查找"
            value={query}
            disabled={!ready}
            onChange={(event) => handleSearchChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                findNext(event.shiftKey);
              } else if (event.key === 'Escape') {
                handleSearchChange('');
              }
            }}
          />
          <span className="pdf-search-count">{matchLabel}</span>
          <button
            type="button"
            className={buttonClass}
            onClick={() => findNext(true)}
            disabled={!ready || !query}
            title="上一处匹配"
          >
            ↑
          </button>
          <button
            type="button"
            className={buttonClass}
            onClick={() => findNext(false)}
            disabled={!ready || !query}
            title="下一处匹配"
          >
            ↓
          </button>
        </div>
        <div className="pdf-toolbar-spacer" />
        <button
          type="button"
          className={buttonClass}
          onClick={() => stepZoom(-0.25)}
          disabled={!ready}
        >
          −
        </button>
        <span className="pdf-zoom-indicator">{scalePercent}%</span>
        <button
          type="button"
          className={buttonClass}
          onClick={() => stepZoom(0.25)}
          disabled={!ready}
        >
          +
        </button>
        <button
          type="button"
          className={
            scalePreset === 'page-width' ? `${buttonClass} pdf-toggle-active` : buttonClass
          }
          onClick={() => applyPreset('page-width')}
          disabled={!ready}
        >
          适应宽度
        </button>
        <button
          type="button"
          className={scalePreset === 'page-fit' ? `${buttonClass} pdf-toggle-active` : buttonClass}
          onClick={() => applyPreset('page-fit')}
          disabled={!ready}
        >
          适应整页
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={rotate}
          disabled={!ready}
          title={`旋转（当前 ${rotation}°）`}
        >
          旋转
        </button>
        <a className={buttonClass} href={url || undefined} download={downloadName}>
          下载
        </a>
      </div>
      <div className="pdf-viewer-body">
        <div
          className="pdf-scroll"
          ref={scrollRef}
          style={{ position: 'absolute', inset: 0, overflow: 'auto' }}
        >
          <div className="pdfViewer" ref={viewerContainerRef} />
        </div>
        {!error && !ready && (
          <div className="pdf-state">{loading ? '正在加载 PDF…' : '正在准备页面…'}</div>
        )}
        {error && <div className="pdf-state pdf-state-error">{error}</div>}
      </div>
    </div>
  );
}
