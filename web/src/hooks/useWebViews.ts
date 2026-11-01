import { useCallback, useEffect, useState } from 'react';
import type { WebViewInstance, WebViewMode } from '../types';
import { getWebViewStorageKey } from '../utils/webviewUtils';
import { createId } from '../utils/idUtils';

interface WebViewState {
  workspaceId: string;
  instances: WebViewInstance[];
  activeId: string | null;
  mode: WebViewMode;
  nextIndex: number;
}

function createEmptyState(workspaceId: string | null): WebViewState {
  return {
    workspaceId: workspaceId ?? '',
    instances: [],
    activeId: null,
    mode: 'exclusive',
    nextIndex: 1
  };
}

function sanitizeInstances(value: unknown): WebViewInstance[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is WebViewInstance =>
    Boolean(item) &&
    typeof (item as WebViewInstance).id === 'string' &&
    typeof (item as WebViewInstance).name === 'string'
  );
}

function loadWebViewState(workspaceId: string | null): WebViewState {
  const empty = createEmptyState(workspaceId);
  if (!workspaceId) return empty;
  try {
    const raw = window.localStorage.getItem(getWebViewStorageKey(workspaceId));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<WebViewState>;
    const instances = sanitizeInstances(parsed.instances);
    const activeId = instances.some((instance) => instance.id === parsed.activeId)
      ? parsed.activeId ?? null
      : instances[0]?.id ?? null;
    const nextIndex =
      typeof parsed.nextIndex === 'number' && Number.isFinite(parsed.nextIndex) && parsed.nextIndex > 0
        ? Math.floor(parsed.nextIndex)
        : instances.length + 1;
    return {
      workspaceId,
      instances,
      activeId,
      mode: parsed.mode === 'split' ? 'split' : 'exclusive',
      nextIndex
    };
  } catch {
    return empty;
  }
}

function persistWebViewState(state: WebViewState): void {
  try {
    window.localStorage.setItem(
      getWebViewStorageKey(state.workspaceId),
      JSON.stringify({
        instances: state.instances,
        activeId: state.activeId,
        mode: state.mode,
        nextIndex: state.nextIndex
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function useWebViews(workspaceId: string | null) {
  const [state, setState] = useState<WebViewState>(() => loadWebViewState(workspaceId));

  useEffect(() => {
    setState(loadWebViewState(workspaceId));
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId || state.workspaceId !== workspaceId) return;
    persistWebViewState(state);
  }, [state, workspaceId]);

  const createInstance = useCallback(() => {
    setState((prev) => {
      if (!prev.workspaceId) return prev;
      const instance: WebViewInstance = {
        id: createId(),
        name: `Claude ${prev.nextIndex}`
      };
      return {
        ...prev,
        instances: [...prev.instances, instance],
        activeId: instance.id,
        nextIndex: prev.nextIndex + 1
      };
    });
  }, []);

  const closeInstance = useCallback((instanceId: string) => {
    setState((prev) => {
      const index = prev.instances.findIndex((instance) => instance.id === instanceId);
      if (index === -1) return prev;
      const instances = prev.instances.filter((instance) => instance.id !== instanceId);
      let activeId = prev.activeId;
      if (activeId === instanceId) {
        activeId = instances[Math.min(index, instances.length - 1)]?.id ?? null;
      }
      return { ...prev, instances, activeId };
    });
  }, []);

  const renameInstance = useCallback((instanceId: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      instances: prev.instances.map((instance) =>
        instance.id === instanceId ? { ...instance, name: trimmed } : instance
      )
    }));
  }, []);

  const selectInstance = useCallback((instanceId: string) => {
    setState((prev) => ({ ...prev, activeId: instanceId }));
  }, []);

  const setMode = useCallback((mode: WebViewMode) => {
    setState((prev) => ({ ...prev, mode }));
  }, []);

  return {
    instances: state.instances,
    activeId: state.activeId,
    mode: state.mode,
    createInstance,
    closeInstance,
    renameInstance,
    selectInstance,
    setMode
  };
}
