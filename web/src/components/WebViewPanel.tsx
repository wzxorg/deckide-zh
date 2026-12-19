import { memo, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import type { WebViewInstance, WebViewMode } from '../types';
import { getClaudeUiUrl } from '../utils/webviewUtils';

interface WebViewPanelProps {
  cwd: string;
  instances: WebViewInstance[];
  activeId: string | null;
  mode: WebViewMode;
  allowSplit: boolean;
  onSelect: (instanceId: string) => void;
  onCreate: () => void;
  onClose: (instanceId: string) => void;
  onRename: (instanceId: string, name: string) => void;
  onModeChange: (mode: WebViewMode) => void;
}

function WebViewFrame({ url, name }: { url: string; name: string }) {
  const [loaded, setLoaded] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setTimedOut(false);
    const timer = window.setTimeout(() => setTimedOut(true), 15000);
    return () => window.clearTimeout(timer);
  }, [url]);

  return (
    <>
      <iframe
        className="webview-iframe"
        src={url}
        title={name}
        allow="clipboard-read; clipboard-write"
        onLoad={() => setLoaded(true)}
      />
      {!loaded && (
        <div className="webview-loading">
          {timedOut ? '加载超时，请确认 Claude UI 可访问并允许被嵌入' : `正在加载 ${name}…`}
        </div>
      )}
    </>
  );
}

export const WebViewPanel = memo(function WebViewPanel({
  cwd,
  instances,
  activeId,
  mode,
  allowSplit,
  onSelect,
  onCreate,
  onClose,
  onRename,
  onModeChange
}: WebViewPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRenameRef = useRef(false);
  const tabListRef = useRef<HTMLDivElement>(null);
  const url = getClaudeUiUrl(cwd);
  const activeInstance = instances.find((instance) => instance.id === activeId) ?? instances[0] ?? null;

  useEffect(() => {
    if (!editingId) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editingId]);

  useEffect(() => {
    const list = tabListRef.current;
    if (!list || !activeInstance?.id) return;
    const activeTab = list.querySelector<HTMLElement>(
      `[data-webview-id="${CSS.escape(activeInstance.id)}"]`
    );
    if (!activeTab) return;
    const listRect = list.getBoundingClientRect();
    const tabRect = activeTab.getBoundingClientRect();
    const padding = 8;
    if (tabRect.left < listRect.left + padding) {
      list.scrollLeft -= listRect.left + padding - tabRect.left;
    } else if (tabRect.right > listRect.right - padding) {
      list.scrollLeft += tabRect.right - (listRect.right - padding);
    }
  }, [activeInstance?.id, instances.length]);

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
  }, [instances.length]);

  const startRename = (instance: WebViewInstance) => {
    cancelRenameRef.current = false;
    setEditingId(instance.id);
    setDraftName(instance.name);
  };

  const commitRename = () => {
    if (!editingId) return;
    if (!cancelRenameRef.current) {
      onRename(editingId, draftName);
    }
    cancelRenameRef.current = false;
    setEditingId(null);
  };

  const cancelRename = () => {
    cancelRenameRef.current = true;
    setEditingId(null);
  };

  return (
    <section className="webview-panel">
      <div className="webview-tabs">
        <div className="webview-tabs-list" ref={tabListRef}>
          {instances.map((instance) =>
            editingId === instance.id ? (
              <div key={instance.id} data-webview-id={instance.id} className="webview-tab webview-tab-editing">
                <input
                  ref={inputRef}
                  className="webview-tab-input"
                  value={draftName}
                  maxLength={60}
                  onChange={(event) => setDraftName(event.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      commitRename();
                    } else if (event.key === 'Escape') {
                      event.preventDefault();
                      cancelRename();
                    }
                  }}
                />
              </div>
            ) : (
              <button
                key={instance.id}
                type="button"
                data-webview-id={instance.id}
                className={clsx('webview-tab', instance.id === activeInstance?.id && 'active')}
                onClick={() => onSelect(instance.id)}
                onDoubleClick={() => startRename(instance)}
                title="双击重命名"
              >
                <span className="webview-tab-name">{instance.name}</span>
                <span
                  className="webview-tab-close"
                  role="button"
                  aria-label="关闭实例"
                  onDoubleClick={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    onClose(instance.id);
                  }}
                >
                  ×
                </span>
              </button>
            )
          )}
          <button
            type="button"
            className="webview-tab webview-tab-add"
            onClick={onCreate}
            title="新建 Claude 实例"
            aria-label="新建 Claude 实例"
          >
            +
          </button>
        </div>
        <div className="webview-mode-actions">
          <button
            type="button"
            className={clsx('webview-mode-btn', mode === 'exclusive' && 'active')}
            onClick={() => onModeChange('exclusive')}
          >
            独占
          </button>
          {allowSplit && (
            <button
              type="button"
              className={clsx('webview-mode-btn', mode === 'split' && 'active')}
              onClick={() => onModeChange('split')}
            >
              分屏
            </button>
          )}
        </div>
      </div>
      <div className="webview-body">
        {instances.length === 0 ? (
          <div className="webview-empty">
            <span>还没有 Claude 实例</span>
            <button type="button" className="webview-empty-add" onClick={onCreate}>
              新建实例
            </button>
          </div>
        ) : (
          instances.map((instance) => (
            <div
              key={instance.id}
              className={clsx('webview-frame', instance.id === activeInstance?.id && 'active')}
            >
              <WebViewFrame url={url} name={instance.name} />
            </div>
          ))
        )}
      </div>
    </section>
  );
});
