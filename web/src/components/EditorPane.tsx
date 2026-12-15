import { lazy, Suspense, useEffect, useRef, useCallback, useState } from 'react';
import clsx from 'clsx';
import Editor, { type OnMount } from '@monaco-editor/react';
import type { EditorFile } from '../types';
import { EDITOR_FONT_FAMILY, EDITOR_FONT_SIZE } from '../constants';
import { isCsvPath } from '../utils';

const MarkdownPreview = lazy(() =>
  import('./MarkdownPreview').then((module) => ({ default: module.MarkdownPreview }))
);

const PdfPreview = lazy(() =>
  import('./PdfPreview').then((module) => ({ default: module.PdfPreview }))
);

const ImagePreview = lazy(() =>
  import('./ImagePreview').then((module) => ({ default: module.ImagePreview }))
);

const CsvPreview = lazy(() =>
  import('./CsvPreview').then((module) => ({ default: module.CsvPreview }))
);

type EditorViewMode = 'edit' | 'preview' | 'split';

interface EditorPaneProps {
  files: EditorFile[];
  activeFileId: string | null;
  onSelectFile: (fileId: string) => void;
  onCloseFile: (fileId: string) => void;
  onChangeFile: (fileId: string, contents: string) => void;
  onSaveFile?: (fileId: string) => void;
  onReloadFile?: (fileId: string) => void;
  savingFileId: string | null;
  theme: 'light' | 'dark';
  workspaceId: string | null;
}

const LABEL_EMPTY = '请选择文件';
const MONACO_THEME_DARK = 'vs-dark';
const MONACO_THEME_LIGHT = 'vs';

// File extension to icon mapping
function getFileIcon(filename: string): { icon: string; color: string } {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const iconMap: Record<string, { icon: string; color: string }> = {
    ts: { icon: 'TS', color: '#3178c6' },
    tsx: { icon: 'TSX', color: '#3178c6' },
    js: { icon: 'JS', color: '#f7df1e' },
    jsx: { icon: 'JSX', color: '#61dafb' },
    json: { icon: '{ }', color: '#cbcb41' },
    html: { icon: '<>', color: '#e34c26' },
    css: { icon: '#', color: '#264de4' },
    scss: { icon: 'S', color: '#cc6699' },
    md: { icon: 'M↓', color: '#083fa1' },
    pdf: { icon: 'PDF', color: '#d32f2f' },
    png: { icon: 'IMG', color: '#26a69a' },
    apng: { icon: 'IMG', color: '#26a69a' },
    jpg: { icon: 'IMG', color: '#26a69a' },
    jpeg: { icon: 'IMG', color: '#26a69a' },
    jpe: { icon: 'IMG', color: '#26a69a' },
    jfif: { icon: 'IMG', color: '#26a69a' },
    gif: { icon: 'IMG', color: '#26a69a' },
    webp: { icon: 'IMG', color: '#26a69a' },
    avif: { icon: 'IMG', color: '#26a69a' },
    bmp: { icon: 'IMG', color: '#26a69a' },
    ico: { icon: 'IMG', color: '#26a69a' },
    svg: { icon: 'IMG', color: '#26a69a' },
    tif: { icon: 'IMG', color: '#26a69a' },
    tiff: { icon: 'IMG', color: '#26a69a' },
    heic: { icon: 'IMG', color: '#26a69a' },
    heif: { icon: 'IMG', color: '#26a69a' },
    jxl: { icon: 'IMG', color: '#26a69a' },
    csv: { icon: 'CSV', color: '#217346' },
    tsv: { icon: 'TSV', color: '#217346' },
    py: { icon: 'PY', color: '#3776ab' },
    go: { icon: 'GO', color: '#00add8' },
    rs: { icon: 'RS', color: '#dea584' },
    java: { icon: 'J', color: '#b07219' },
    sql: { icon: 'SQL', color: '#e38c00' },
    yml: { icon: 'Y', color: '#cb171e' },
    yaml: { icon: 'Y', color: '#cb171e' },
    sh: { icon: '$', color: '#89e051' },
    bash: { icon: '$', color: '#89e051' },
    txt: { icon: 'TXT', color: '#6a737d' },
  };
  return iconMap[ext] || { icon: '📄', color: 'var(--ink-muted)' };
}

// Get language display name
function getLanguageDisplay(language: string): string {
  const langMap: Record<string, string> = {
    typescript: 'TypeScript',
    typescriptreact: 'TypeScript React',
    javascript: 'JavaScript',
    javascriptreact: 'JavaScript React',
    json: 'JSON',
    html: 'HTML',
    css: 'CSS',
    scss: 'SCSS',
    markdown: 'Markdown',
    pdf: 'PDF',
    image: 'Image',
    python: 'Python',
    go: 'Go',
    rust: 'Rust',
    java: 'Java',
    sql: 'SQL',
    yaml: 'YAML',
    shell: 'Shell',
    plaintext: 'Plain Text',
  };
  return langMap[language] || language;
}

export function EditorPane({
  files,
  activeFileId,
  onSelectFile,
  onCloseFile,
  onChangeFile,
  onSaveFile,
  onReloadFile,
  savingFileId,
  theme,
  workspaceId
}: EditorPaneProps) {
  const activeFile = files.find((file) => file.id === activeFileId);
  const [pendingCloseFileId, setPendingCloseFileId] = useState<string | null>(null);
  const pendingCloseFile = files.find((file) => file.id === pendingCloseFileId) ?? null;
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const [cursorPosition, setCursorPosition] = useState({ line: 1, column: 1 });
  const [previewState, setPreviewState] = useState<{ fileId: string | null; mode: EditorViewMode }>({
    fileId: null,
    mode: 'edit'
  });
  const [splitPercent, setSplitPercent] = useState(50);
  const [isNarrow, setIsNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches
  );
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const tabListRef = useRef<HTMLDivElement>(null);

  const isMarkdown = activeFile?.language === 'markdown';
  const isCsv = Boolean(activeFile && isCsvPath(activeFile.path));
  const isPreviewable = isMarkdown || isCsv;
  const isPdf = activeFile?.kind === 'pdf';
  const isImage = activeFile?.kind === 'image';
  const requestedMode = previewState.fileId === activeFileId ? previewState.mode : 'edit';
  const viewMode: EditorViewMode = isPreviewable
    ? isNarrow && requestedMode === 'split'
      ? 'preview'
      : requestedMode
    : 'edit';

  const handleEditorMount: OnMount = useCallback((editor) => {
    editorRef.current = editor;
    editor.onDidChangeCursorPosition((e) => {
      setCursorPosition({
        line: e.position.lineNumber,
        column: e.position.column
      });
    });
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!activeFileId || isPdf || isImage) return;
      const isSave =
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 's';
      if (!isSave) return;
      event.preventDefault();
      onSaveFile?.(activeFileId);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeFileId, isPdf, isImage, onSaveFile]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 720px)');
    const syncNarrow = () => setIsNarrow(mediaQuery.matches);
    syncNarrow();
    mediaQuery.addEventListener('change', syncNarrow);
    return () => mediaQuery.removeEventListener('change', syncNarrow);
  }, []);

  useEffect(() => {
    if (!isPreviewable) return;
    const handleTogglePreview = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.key.toLowerCase() !== 'v') {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setPreviewState((prev) => {
        const currentMode = prev.fileId === activeFileId ? prev.mode : 'edit';
        return { fileId: activeFileId, mode: currentMode === 'preview' ? 'edit' : 'preview' };
      });
    };
    window.addEventListener('keydown', handleTogglePreview, true);
    return () => window.removeEventListener('keydown', handleTogglePreview, true);
  }, [activeFileId, isPreviewable]);

  useEffect(() => {
    if (viewMode !== 'preview') {
      editorRef.current?.layout();
    }
  }, [viewMode]);

  useEffect(() => {
    if (!pendingCloseFileId) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setPendingCloseFileId(null);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [pendingCloseFileId]);

  const togglePreview = useCallback(() => {
    setPreviewState((prev) => {
      const currentMode = prev.fileId === activeFileId ? prev.mode : 'edit';
      return { fileId: activeFileId, mode: currentMode === 'preview' ? 'edit' : 'preview' };
    });
  }, [activeFileId]);

  const toggleSplit = useCallback(() => {
    setPreviewState((prev) => {
      const currentMode = prev.fileId === activeFileId ? prev.mode : 'edit';
      return { fileId: activeFileId, mode: currentMode === 'split' ? 'edit' : 'split' };
    });
  }, [activeFileId]);

  const handleSplitPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const handlePointerMove = (moveEvent: PointerEvent) => {
      const percent = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.min(75, Math.max(25, percent)));
    };
    const handlePointerUp = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      editorRef.current?.layout();
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  }, []);

  const requestCloseFile = useCallback((fileId: string) => {
    const file = files.find((item) => item.id === fileId);
    if (file?.dirty) {
      setPendingCloseFileId(fileId);
      return;
    }
    onCloseFile(fileId);
  }, [files, onCloseFile]);

  const handleConfirmClose = useCallback(() => {
    if (!pendingCloseFileId) return;
    onCloseFile(pendingCloseFileId);
    setPendingCloseFileId(null);
  }, [onCloseFile, pendingCloseFileId]);

  const handleCancelClose = useCallback(() => {
    setPendingCloseFileId(null);
  }, []);

  const handleReloadActiveFile = useCallback(() => {
    if (!activeFile || !onReloadFile || activeFile.kind !== 'text') return;
    if (
      activeFile.dirty &&
      !window.confirm(`文件「${activeFile.name}」有未保存的修改，重新加载会丢弃这些修改，是否继续？`)
    ) {
      return;
    }
    onReloadFile(activeFile.id);
  }, [activeFile, onReloadFile]);

  const handleCloseTab = (e: React.MouseEvent, fileId: string) => {
    e.stopPropagation();
    requestCloseFile(fileId);
  };

  const handleTabMiddleClick = (e: React.MouseEvent, fileId: string) => {
    if (e.button === 1) {
      e.preventDefault();
      requestCloseFile(fileId);
    }
  };

  useEffect(() => {
    const list = tabListRef.current;
    if (!list || !activeFileId) return;
    const activeTab = list.querySelector<HTMLElement>(`[data-file-id="${CSS.escape(activeFileId)}"]`);
    if (!activeTab) return;
    const listRect = list.getBoundingClientRect();
    const tabRect = activeTab.getBoundingClientRect();
    const padding = 8;
    if (tabRect.left < listRect.left + padding) {
      list.scrollLeft -= listRect.left + padding - tabRect.left;
    } else if (tabRect.right > listRect.right - padding) {
      list.scrollLeft += tabRect.right - (listRect.right - padding);
    }
  }, [activeFileId, files.length]);

  useEffect(() => {
    const list = tabListRef.current;
    if (!list) return;
    const handleWheel = (event: WheelEvent) => {
      if (list.scrollWidth <= list.clientWidth) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      list.scrollLeft += event.deltaY;
    };
    list.addEventListener('wheel', handleWheel, { passive: false });
    return () => list.removeEventListener('wheel', handleWheel);
  }, [files.length]);

  if (files.length === 0) {
    return (
      <div className="editor-container editor-empty">
        <div className="editor-welcome">
          <div className="editor-welcome-icon">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M13 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V9z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="13 2 13 9 20 9" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="editor-welcome-text">{LABEL_EMPTY}</div>
          <div className="editor-welcome-hint">
            从左侧文件树中选择文件
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="editor-container">
      {/* Tab Bar */}
      <div className="editor-tabs">
        <div className="editor-tabs-list" ref={tabListRef}>
          {files.map((file) => {
            const { icon, color } = getFileIcon(file.name);
            const isActive = file.id === activeFileId;
            const isSaving = savingFileId === file.id;
            return (
              <div
                key={file.id}
                data-file-id={file.id}
                className={clsx('editor-tab', isActive && 'active', file.dirty && 'dirty')}
                onClick={() => onSelectFile(file.id)}
                onMouseDown={(e) => handleTabMiddleClick(e, file.id)}
                role="tab"
                aria-selected={isActive}
                tabIndex={0}
              >
                <span className="editor-tab-icon" style={{ color }}>
                  {icon}
                </span>
                <span className="editor-tab-name">
                  {file.name}
                </span>
                {file.dirty && !isSaving && (
                  <span className="editor-tab-dirty" aria-label="未保存">●</span>
                )}
                {isSaving && (
                  <span className="editor-tab-saving" aria-label="保存中">
                    <svg viewBox="0 0 24 24" className="spin">
                      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="30 70" />
                    </svg>
                  </span>
                )}
                <button
                  type="button"
                  className="editor-tab-close"
                  onClick={(e) => handleCloseTab(e, file.id)}
                  aria-label="关闭"
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
        {activeFile && activeFile.kind === 'text' && onSaveFile && (
          <button
            type="button"
            className="editor-preview-btn editor-save-btn"
            onClick={() => onSaveFile(activeFile.id)}
            disabled={!activeFile.dirty || savingFileId === activeFile.id}
            title="保存"
            aria-label="保存"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 3h11l3 3v15H5z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
              <path d="M8 3v5h7V3M8 21v-7h8v7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        {activeFile && activeFile.kind === 'text' && onReloadFile && (
          <button
            type="button"
            className="editor-preview-btn editor-reload-btn"
            onClick={handleReloadActiveFile}
            disabled={savingFileId === activeFile.id}
            title="重新加载文件"
            aria-label="重新加载文件"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 11a8 8 0 10-2.35 5.65M20 5v6h-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        {isPreviewable && activeFile && (
          <div className="editor-preview-actions">
            <button
              type="button"
              className={clsx('editor-preview-btn', viewMode === 'preview' && 'active')}
              onClick={togglePreview}
              title="预览"
              aria-label="预览"
              aria-pressed={viewMode === 'preview'}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" fill="none" stroke="currentColor" strokeWidth="1.6" />
                <circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </button>
            <button
              type="button"
              className={clsx('editor-preview-btn', 'editor-preview-split-btn', viewMode === 'split' && 'active')}
              onClick={toggleSplit}
              title="分屏预览"
              aria-label="分屏预览"
              aria-pressed={viewMode === 'split'}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                <path d="M12 4v16" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {/* Breadcrumb */}
      {activeFile && (
        <div className="editor-breadcrumb">
          <span className="editor-breadcrumb-path">{activeFile.path}</span>
        </div>
      )}

      {/* Editor Area */}
      <div className="editor-content">
        {activeFile ? (
          isPdf ? (
            <Suspense fallback={<div className="pdf-state">正在加载 PDF 预览…</div>}>
              <PdfPreview workspaceId={workspaceId} filePath={activeFile.path} />
            </Suspense>
          ) : isImage ? (
            <Suspense fallback={<div className="image-preview-loading">正在加载图片…</div>}>
              <ImagePreview workspaceId={workspaceId} filePath={activeFile.path} />
            </Suspense>
          ) : (
          <div
            ref={splitContainerRef}
            className={clsx('editor-preview-layout', `mode-${viewMode}`)}
          >
            <div
              className="editor-main"
              style={viewMode === 'split' ? { flexBasis: `${splitPercent}%` } : undefined}
            >
              <Editor
                height="100%"
                theme={theme === 'dark' ? MONACO_THEME_DARK : MONACO_THEME_LIGHT}
                language={activeFile.language}
                value={activeFile.contents}
                onChange={(value) => onChangeFile(activeFile.id, value ?? '')}
                onMount={handleEditorMount}
                options={{
                  fontFamily: EDITOR_FONT_FAMILY,
                  fontSize: EDITOR_FONT_SIZE,
                  fontLigatures: true,
                  minimap: { enabled: true, scale: 1, showSlider: 'mouseover' },
                  smoothScrolling: true,
                  cursorBlinking: 'smooth',
                  cursorSmoothCaretAnimation: 'on',
                  renderLineHighlight: 'all',
                  scrollBeyondLastLine: false,
                  wordWrap: isMarkdown ? 'on' : 'off',
                  automaticLayout: true,
                  padding: { top: 8, bottom: 8 },
                  lineNumbers: 'on',
                  renderWhitespace: 'selection',
                  bracketPairColorization: { enabled: true },
                  guides: {
                    bracketPairs: true,
                    indentation: true
                  }
                }}
              />
            </div>
            {viewMode !== 'edit' && (
              <>
                {viewMode === 'split' && (
                  <div
                    className="editor-split-divider"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="调整预览宽度"
                    onPointerDown={handleSplitPointerDown}
                  />
                )}
                <div className="markdown-preview-pane">
                  <Suspense fallback={<div className="markdown-preview-loading">加载预览...</div>}>
                    {isCsv ? (
                      <CsvPreview
                        key={activeFile.id}
                        content={activeFile.contents}
                        filePath={activeFile.path}
                      />
                    ) : (
                      <MarkdownPreview
                        content={activeFile.contents}
                        workspaceId={workspaceId}
                        filePath={activeFile.path}
                      />
                    )}
                  </Suspense>
                </div>
              </>
            )}
          </div>
          )
        ) : (
          <div className="editor-no-file">
            <span>{LABEL_EMPTY}</span>
          </div>
        )}
      </div>

      {/* Status Bar */}
      {activeFile && (
        <div className="editor-statusbar">
          <div className="editor-statusbar-left">
            <span className="editor-status-item">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 3v12M18 9a3 3 0 110 6 3 3 0 010-6zM6 21a3 3 0 110-6 3 3 0 010 6z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="M18 12c0 3-3 4-6 4s-6-1-6-4" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
              main
            </span>
          </div>
          <div className="editor-statusbar-right">
            {isPdf ? (
              <span className="editor-status-item">PDF</span>
            ) : isImage ? (
              <span className="editor-status-item">Image</span>
            ) : (
              <>
                <span className="editor-status-item">
                  Ln {cursorPosition.line}, Col {cursorPosition.column}
                </span>
                <span className="editor-status-item">UTF-8</span>
                <span className="editor-status-item">
                  {getLanguageDisplay(activeFile.language)}
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {pendingCloseFile && (
        <div
          className="fixed inset-0 bg-black/50 grid place-items-center z-[1100]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-close-title"
          onClick={handleCancelClose}
        >
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="text-[14px] font-semibold mb-3" id="unsaved-close-title">
              未保存的更改
            </div>
            <p className="m-0 text-[13px] text-ink-muted">
              文件「{pendingCloseFile.name}」尚未保存，确定要关闭吗？未保存的更改将丢失。
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                className="bg-transparent text-ink border-0 px-2 py-1 text-xs rounded-[2px] cursor-pointer hover:bg-list-hover"
                onClick={handleCancelClose}
                autoFocus
              >
                取消
              </button>
              <button
                type="button"
                className="bg-[#f14c4c] text-white border-0 px-3.5 py-1.5 text-[13px] font-medium rounded-[2px] cursor-pointer hover:opacity-90"
                onClick={handleConfirmClose}
              >
                不保存并关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
