import { useCallback, useEffect, useState } from 'react';
import type { Workspace } from '../types';
import { listWorkspaces, createWorkspace as apiCreateWorkspace, deleteWorkspace as apiDeleteWorkspace } from '../api';
import { getErrorMessage, normalizeWorkspacePath, createEmptyWorkspaceState } from '../utils';

interface UseWorkspacesProps {
  setStatusMessage: (message: string) => void;
  defaultRoot: string;
  initializeWorkspaceStates: (workspaceIds: string[]) => void;
  setWorkspaceStates: React.Dispatch<React.SetStateAction<Record<string, import('../types').WorkspaceState>>>;
}

export const useWorkspaces = ({
  setStatusMessage,
  defaultRoot,
  initializeWorkspaceStates,
  setWorkspaceStates
}: UseWorkspacesProps) => {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [editorWorkspaceId, setEditorWorkspaceId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    listWorkspaces()
      .then((data) => {
        if (!alive) return;
        setWorkspaces(data);
        setEditorWorkspaceId((prev) => {
          if (prev && data.some((workspace) => workspace.id === prev)) {
            return prev;
          }
          return null;
        });
        initializeWorkspaceStates(data.map((workspace) => workspace.id));
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setStatusMessage(
          `无法获取工作区: ${getErrorMessage(error)}`
        );
      });

    return () => {
      alive = false;
    };
  }, [setStatusMessage, initializeWorkspaceStates]);

  const handleCreateWorkspace = useCallback(
    async (path: string) => {
      const trimmedPath = path.trim();
      const resolvedPath = trimmedPath || defaultRoot;
      if (!resolvedPath) {
        setStatusMessage(
          '请输入路径。'
        );
        return null;
      }
      const normalized = normalizeWorkspacePath(resolvedPath);
      const exists = workspaces.some(
        (workspace) => normalizeWorkspacePath(workspace.path) === normalized
      );
      if (exists) {
        setStatusMessage(
          '无法添加相同路径的工作区。'
        );
        return null;
      }
      try {
        const workspace = await apiCreateWorkspace(resolvedPath);
        setWorkspaces((prev) => [...prev, workspace]);
        setEditorWorkspaceId(workspace.id);
        setWorkspaceStates((prev) => ({
          ...prev,
          [workspace.id]: createEmptyWorkspaceState()
        }));
        return workspace;
      } catch (error: unknown) {
        setStatusMessage(
          `无法添加工作区: ${getErrorMessage(error)}`
        );
        return null;
      }
    },
    [workspaces, defaultRoot, setStatusMessage, setWorkspaceStates]
  );

  const handleDeleteWorkspace = useCallback(
    async (workspaceId: string) => {
      try {
        await apiDeleteWorkspace(workspaceId);
        setWorkspaces((prev) => prev.filter((w) => w.id !== workspaceId));
        setEditorWorkspaceId((prev) => (prev === workspaceId ? null : prev));
        setWorkspaceStates((prev) => {
          const next = { ...prev };
          delete next[workspaceId];
          return next;
        });
      } catch (error: unknown) {
        setStatusMessage(
          `无法删除工作区: ${getErrorMessage(error)}`
        );
      }
    },
    [setStatusMessage, setWorkspaceStates]
  );

  return {
    workspaces,
    editorWorkspaceId,
    setEditorWorkspaceId,
    handleCreateWorkspace,
    handleDeleteWorkspace
  };
};
