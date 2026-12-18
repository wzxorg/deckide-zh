import { useState, useCallback, useEffect, useRef } from 'react';
import clsx from 'clsx';
import type { Workspace, WorkspaceState, SidebarPanel, FileTreeNode, GitFileStatus } from '../types';
import type { GitState } from '../hooks/useGitState';
import { FileTree } from './FileTree';
import { SourceControl } from './SourceControl';
import { EditorPane } from './EditorPane';
import { DiffViewer } from './DiffViewer';
import { WebViewPanel } from './WebViewPanel';
import { useWebViews } from '../hooks/useWebViews';
import type { ThemeMode } from '../utils/themeUtils';
import { STORAGE_KEY_SIDEBAR_WIDTH } from '../constants';

const SIDEBAR_DEFAULT_WIDTH = 220;
const SIDEBAR_MIN_WIDTH = 160;
const SIDEBAR_MAX_WIDTH = 520;
const SIDEBAR_ACTIVITY_BAR_WIDTH = 48;
const SIDEBAR_RESIZER_WIDTH = 5;
const EDITOR_MIN_WIDTH = 320;

function clampSidebarWidth(width: number): number {
  const viewportMax = window.innerWidth - SIDEBAR_ACTIVITY_BAR_WIDTH - SIDEBAR_RESIZER_WIDTH - EDITOR_MIN_WIDTH;
  const maxWidth = Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, viewportMax));
  return Math.min(Math.max(width, SIDEBAR_MIN_WIDTH), maxWidth);
}

function getInitialSidebarWidth(): number {
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY_SIDEBAR_WIDTH));
    if (Number.isFinite(stored) && stored > 0) return clampSidebarWidth(stored);
  } catch {
    // ignore storage errors
  }
  return clampSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
}

interface WorkspaceEditorProps {
  activeWorkspace: Workspace | null;
  defaultRoot: string;
  activeWorkspaceState: WorkspaceState;
  editorWorkspaceId: string | null;
  gitState: GitState;
  theme: ThemeMode;
  savingFileId: string | null;
  onCloseWorkspaceEditor: () => void;
  onToggleDir: (node: FileTreeNode) => void;
  onOpenFile: (node: FileTreeNode) => void;
  onRefreshTree: () => void;
  onCreateFile: (parentPath: string, fileName: string) => void;
  onCreateDirectory: (parentPath: string, dirName: string) => void;
  onDeleteFile: (filePath: string) => void;
  onDeleteDirectory: (dirPath: string) => void;
  onRefreshGit: () => void;
  onSelectRepo: (repoPath: string) => void;
  onStageFile: (path: string) => void;
  onUnstageFile: (path: string) => void;
  onStageAll: () => void;
  onUnstageAll: () => void;
  onCommit: (message: string) => Promise<boolean>;
  onDiscardFile: (path: string) => void;
  onShowDiff: (file: GitFileStatus) => void;
  onCloseDiff: () => void;
  onPush: () => void;
  onPull: () => void;
  onLoadBranches: () => void;
  onCheckoutBranch: (branchName: string) => void;
  onCreateBranch: (branchName: string) => void;
  onLoadLogs: () => void;
  onSelectFile: (fileId: string) => void;
  onCloseFile: (fileId: string) => void;
  onChangeFile: (fileId: string, contents: string) => void;
  onSaveFile: (fileId: string) => void;
  onReloadFile: (fileId: string) => void;
}

export function WorkspaceEditor({
  activeWorkspace,
  defaultRoot,
  activeWorkspaceState,
  editorWorkspaceId,
  gitState,
  theme,
  savingFileId,
  onCloseWorkspaceEditor,
  onToggleDir,
  onOpenFile,
  onRefreshTree,
  onCreateFile,
  onCreateDirectory,
  onDeleteFile,
  onDeleteDirectory,
  onRefreshGit,
  onSelectRepo,
  onStageFile,
  onUnstageFile,
  onStageAll,
  onUnstageAll,
  onCommit,
  onDiscardFile,
  onShowDiff,
  onCloseDiff,
  onPush,
  onPull,
  onLoadBranches,
  onCheckoutBranch,
  onCreateBranch,
  onLoadLogs,
  onSelectFile,
  onCloseFile,
  onChangeFile,
  onSaveFile,
  onReloadFile
}: WorkspaceEditorProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [sidebarPanel, setSidebarPanel] = useState<SidebarPanel>('files');
  const [sidebarWidth, setSidebarWidth] = useState(getInitialSidebarWidth);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const sidebarWidthRef = useRef(sidebarWidth);
  const resizeStartRef = useRef<{ x: number; width: number } | null>(null);
  const {
    instances: webViewInstances,
    activeId: activeWebViewId,
    mode: webViewMode,
    createInstance: createWebViewInstance,
    closeInstance: closeWebViewInstance,
    renameInstance: renameWebViewInstance,
    selectInstance: selectWebViewInstance,
    setMode: setWebViewMode
  } = useWebViews(editorWorkspaceId);
  const [isWebPanelVisible, setIsWebPanelVisible] = useState(false);
  const [isWebPanelMounted, setIsWebPanelMounted] = useState(false);
  const [isNarrow, setIsNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches
  );
  const [webSplitPercent, setWebSplitPercent] = useState(50);
  const webSplitContainerRef = useRef<HTMLDivElement>(null);
  const webSplitStartRef = useRef<{ x: number; percent: number } | null>(null);
  const effectiveWebViewMode = isNarrow && webViewMode === 'split' ? 'exclusive' : webViewMode;
  const isWebViewShown = isWebPanelMounted && isWebPanelVisible;

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 720px)');
    const syncNarrow = () => setIsNarrow(mediaQuery.matches);
    syncNarrow();
    mediaQuery.addEventListener('change', syncNarrow);
    return () => mediaQuery.removeEventListener('change', syncNarrow);
  }, []);

  useEffect(() => {
    setIsWebPanelVisible(false);
    setIsWebPanelMounted(false);
  }, [editorWorkspaceId]);

  const handleOpenFileMobile = useCallback((node: FileTreeNode) => {
    onOpenFile(node);
    setIsSidebarOpen(false);
  }, [onOpenFile]);

  const handleSidebarPanelClick = useCallback((panel: SidebarPanel) => {
    const canCollapse = window.matchMedia('(min-width: 721px)').matches;
    if (canCollapse && !isSidebarCollapsed && sidebarPanel === panel) {
      setIsSidebarCollapsed(true);
      return;
    }
    setIsSidebarCollapsed(false);
    setSidebarPanel(panel);
    if (panel === 'git') {
      onRefreshGit();
    }
  }, [isSidebarCollapsed, onRefreshGit, sidebarPanel]);

  const handleSidebarResizeStart = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const sidebar = sidebarRef.current;
    if (!sidebar) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeStartRef.current = { x: event.clientX, width: sidebar.getBoundingClientRect().width };
    document.body.style.userSelect = 'none';
  }, []);

  const handleSidebarResizeMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const start = resizeStartRef.current;
    if (!start) return;
    const width = clampSidebarWidth(start.width + event.clientX - start.x);
    sidebarWidthRef.current = width;
    setSidebarWidth(width);
  }, []);

  const handleSidebarResizeEnd = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    resizeStartRef.current = null;
    document.body.style.userSelect = '';
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    try {
      window.localStorage.setItem(STORAGE_KEY_SIDEBAR_WIDTH, String(sidebarWidthRef.current));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleToggleWebPanel = useCallback(() => {
    if (isWebPanelMounted && isWebPanelVisible) {
      setIsWebPanelVisible(false);
      return;
    }
    setIsWebPanelMounted(true);
    setIsWebPanelVisible(true);
    if (webViewInstances.length === 0) {
      createWebViewInstance();
    }
  }, [createWebViewInstance, isWebPanelMounted, isWebPanelVisible, webViewInstances.length]);

  const handleWebSplitPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    webSplitStartRef.current = { x: event.clientX, percent: webSplitPercent };
    document.body.style.userSelect = 'none';
  }, [webSplitPercent]);

  const handleWebSplitPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const start = webSplitStartRef.current;
    const container = webSplitContainerRef.current;
    if (!start || !container) return;
    const rect = container.getBoundingClientRect();
    const nextPercent = start.percent + ((event.clientX - start.x) / rect.width) * 100;
    setWebSplitPercent(Math.min(75, Math.max(25, nextPercent)));
  }, []);

  const handleWebSplitPointerEnd = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    webSplitStartRef.current = null;
    document.body.style.userSelect = '';
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  const gitChangeCount = gitState.status?.files.length ?? 0;

  return (
    <div className={clsx('workspace-editor-overlay', isSidebarOpen && 'drawer-open')}>
      <div className="workspace-editor-header">
        <button
          type="button"
          className="bg-transparent text-ink border-0 px-2 py-1 text-xs rounded-[2px] cursor-pointer hover:bg-list-hover"
          onClick={onCloseWorkspaceEditor}
        >
          {'返回列表'}
        </button>
        <button
          type="button"
          className={clsx('workspace-webview-btn', isWebPanelVisible && 'active')}
          onClick={handleToggleWebPanel}
          aria-label="Claude UI"
          aria-pressed={isWebPanelVisible}
          title={isWebPanelVisible ? '隐藏 Claude UI（后台继续运行）' : '打开 Claude UI'}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M3 12h18M12 3a15 15 0 010 18M12 3a15 15 0 000 18" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <span className="workspace-webview-btn-label">Claude</span>
        </button>
        <button
          type="button"
          className="sidebar-toggle-btn bg-transparent text-ink border-0 px-2 py-1 text-xs rounded-[2px] cursor-pointer hover:bg-list-hover min-h-[44px] min-w-[44px]"
          onClick={() => setIsSidebarOpen((v) => !v)}
          aria-label="侧边栏"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M3 12h18M3 6h18M3 18h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        </button>
        <div className="workspace-meta">
          {activeWorkspace ? activeWorkspace.path : null}
        </div>
      </div>
      <div
        className={clsx('workspace-editor-grid', isSidebarCollapsed && 'sidebar-collapsed')}
        style={{ '--sidebar-width': `${sidebarWidth}px` } as React.CSSProperties}
      >
        <div className="activity-bar">
          <button
            type="button"
            className={clsx('activity-bar-item', sidebarPanel === 'files' && 'active')}
            onClick={() => handleSidebarPanelClick('files')}
            title={isSidebarCollapsed ? '展开资源管理器' : sidebarPanel === 'files' ? '收起资源管理器' : '资源管理器'}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            className={clsx('activity-bar-item', sidebarPanel === 'git' && 'active')}
            onClick={() => handleSidebarPanelClick('git')}
            title={isSidebarCollapsed ? '展开源代码管理' : sidebarPanel === 'git' ? '收起源代码管理' : '源代码管理'}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 3v12M18 9a3 3 0 110 6 3 3 0 010-6zM6 21a3 3 0 110-6 3 3 0 010 6z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <path d="M18 12c0 3-3 4-6 4s-6-1-6-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            {gitChangeCount > 0 && (
              <span className="activity-bar-badge">{gitChangeCount}</span>
            )}
          </button>
        </div>
        <div className="sidebar-panel" ref={sidebarRef}>
          <div className="sidebar-content">
            {sidebarPanel === 'files' ? (
              <FileTree
                root={activeWorkspace?.path || defaultRoot || ''}
                entries={activeWorkspaceState.tree}
                loading={activeWorkspaceState.treeLoading}
                error={activeWorkspaceState.treeError}
                onToggleDir={onToggleDir}
                onOpenFile={handleOpenFileMobile}
                onRefresh={onRefreshTree}
                onCreateFile={onCreateFile}
                onCreateDirectory={onCreateDirectory}
                onDeleteFile={onDeleteFile}
                onDeleteDirectory={onDeleteDirectory}
                gitFiles={gitState.status?.files}
              />
            ) : (
              <SourceControl
                status={gitState.status}
                loading={gitState.loading}
                error={gitState.error}
                workspaceId={editorWorkspaceId}
                branchStatus={gitState.branchStatus}
                hasRemote={gitState.hasRemote}
                pushing={gitState.pushing}
                pulling={gitState.pulling}
                branches={gitState.branches}
                branchesLoading={gitState.branchesLoading}
                logs={gitState.logs}
                logsLoading={gitState.logsLoading}
                repos={gitState.repos}
                selectedRepoPath={gitState.selectedRepoPath}
                onSelectRepo={onSelectRepo}
                onRefresh={() => onRefreshGit()}
                onStageFile={onStageFile}
                onUnstageFile={onUnstageFile}
                onStageAll={onStageAll}
                onUnstageAll={onUnstageAll}
                onCommit={onCommit}
                onDiscardFile={onDiscardFile}
                onShowDiff={onShowDiff}
                onPush={onPush}
                onPull={onPull}
                onLoadBranches={onLoadBranches}
                onCheckoutBranch={onCheckoutBranch}
                onCreateBranch={onCreateBranch}
                onLoadLogs={onLoadLogs}
              />
            )}
          </div>
        </div>
        <div
          className="sidebar-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="调整侧边栏宽度"
          onPointerDown={handleSidebarResizeStart}
          onPointerMove={handleSidebarResizeMove}
          onPointerUp={handleSidebarResizeEnd}
          onPointerCancel={handleSidebarResizeEnd}
        />
        <div
          ref={webSplitContainerRef}
          className={clsx(
            'workspace-editor-area',
            isWebViewShown && effectiveWebViewMode === 'exclusive' && 'web-exclusive',
            isWebViewShown && effectiveWebViewMode === 'split' && 'web-split'
          )}
        >
          <div
            className="workspace-editor-main"
            style={isWebViewShown && effectiveWebViewMode === 'split' ? { flexBasis: `${webSplitPercent}%` } : undefined}
          >
            <EditorPane
              files={activeWorkspaceState.files}
              activeFileId={activeWorkspaceState.activeFileId}
              onSelectFile={onSelectFile}
              onCloseFile={onCloseFile}
              onChangeFile={onChangeFile}
              onSaveFile={onSaveFile}
              onReloadFile={onReloadFile}
              savingFileId={savingFileId}
              theme={theme}
              workspaceId={editorWorkspaceId}
            />
          </div>
          {isWebViewShown && effectiveWebViewMode === 'split' && (
            <div
              className="workspace-split-divider"
              role="separator"
              aria-orientation="vertical"
              aria-label="调整 Claude UI 宽度"
              onPointerDown={handleWebSplitPointerDown}
              onPointerMove={handleWebSplitPointerMove}
              onPointerUp={handleWebSplitPointerEnd}
              onPointerCancel={handleWebSplitPointerEnd}
            />
          )}
          {isWebPanelMounted && (
            <div className={clsx('webview-host', !isWebPanelVisible && 'webview-host-hidden')}>
              <WebViewPanel
                cwd={activeWorkspace?.path ?? ''}
                instances={webViewInstances}
                activeId={activeWebViewId}
                mode={effectiveWebViewMode}
                allowSplit={!isNarrow}
                onSelect={selectWebViewInstance}
                onCreate={createWebViewInstance}
                onClose={closeWebViewInstance}
                onRename={renameWebViewInstance}
                onModeChange={setWebViewMode}
              />
            </div>
          )}
        </div>
      </div>
      <div
        className="sidebar-overlay"
        onClick={() => setIsSidebarOpen(false)}
        aria-hidden="true"
      />
      {gitState.diffPath && (
        <DiffViewer
          diff={gitState.diff}
          loading={gitState.diffLoading}
          theme={theme}
          onClose={onCloseDiff}
        />
      )}
    </div>
  );
}
