import { useCallback, useState } from 'react';
import type { EditorFile, FileTreeNode, WorkspaceState } from '../types';
import { listFiles, readFile, writeFile, createFile, deleteFile, createDirectory, deleteDirectory } from '../api';
import { getErrorMessage, getLanguageFromPath, isImagePath, toTreeNodes, SAVED_MESSAGE, withTimeout, addTreeNode, removeTreeNode, updateTreeNode } from '../utils';
import { createId } from '../utils/idUtils';

interface UseFileOperationsProps {
  editorWorkspaceId: string | null;
  activeWorkspaceState: WorkspaceState;
  updateWorkspaceState: (workspaceId: string, updater: (state: WorkspaceState) => WorkspaceState) => void;
  setStatusMessage: (message: string) => void;
}

function collectExpandedPaths(nodes: FileTreeNode[], paths = new Set<string>()): Set<string> {
  for (const node of nodes) {
    if (node.type !== 'dir' || !node.expanded) continue;
    paths.add(node.path);
    if (node.children) {
      collectExpandedPaths(node.children, paths);
    }
  }
  return paths;
}

async function hydrateExpandedNodes(
  workspaceId: string,
  nodes: FileTreeNode[],
  expandedPaths: Set<string>
): Promise<FileTreeNode[]> {
  return Promise.all(
    nodes.map(async (node) => {
      if (node.type !== 'dir' || !expandedPaths.has(node.path)) {
        return node;
      }
      try {
        const entries = await listFiles(workspaceId, node.path);
        return {
          ...node,
          expanded: true,
          loading: false,
          children: await hydrateExpandedNodes(workspaceId, toTreeNodes(entries), expandedPaths)
        };
      } catch {
        return { ...node, expanded: false, loading: false, children: undefined };
      }
    })
  );
}

export const useFileOperations = ({
  editorWorkspaceId,
  activeWorkspaceState,
  updateWorkspaceState,
  setStatusMessage
}: UseFileOperationsProps) => {
  const [savingFileId, setSavingFileId] = useState<string | null>(null);

  const handleRefreshTree = useCallback(() => {
    if (!editorWorkspaceId) return;
    const expandedPaths = collectExpandedPaths(activeWorkspaceState.tree);
    updateWorkspaceState(editorWorkspaceId, (state) => ({
      ...state,
      treeLoading: true,
      treeError: null
    }));
    withTimeout(
      (async () => {
        const entries = await listFiles(editorWorkspaceId, '');
        return hydrateExpandedNodes(editorWorkspaceId, toTreeNodes(entries), expandedPaths);
      })(),
      30000
    )
      .then((tree) => {
        updateWorkspaceState(editorWorkspaceId, (state) => ({
          ...state,
          tree,
          treeLoading: false
        }));
      })
      .catch((error: unknown) => {
        updateWorkspaceState(editorWorkspaceId, (state) => ({
          ...state,
          treeLoading: false,
          treeError: getErrorMessage(error)
        }));
      });
  }, [activeWorkspaceState.tree, editorWorkspaceId, updateWorkspaceState]);

  const handleToggleDir = useCallback(
    (node: FileTreeNode) => {
      if (!editorWorkspaceId || node.type !== 'dir' || node.loading) return;
      if (node.expanded) {
        updateWorkspaceState(editorWorkspaceId, (state) => ({
          ...state,
          tree: updateTreeNode(state.tree, node.path, (item) => ({
            ...item,
            expanded: false
          }))
        }));
        return;
      }

      const expandedPaths = collectExpandedPaths(node.children ?? []);
      updateWorkspaceState(editorWorkspaceId, (state) => ({
        ...state,
        tree: updateTreeNode(state.tree, node.path, (item) => ({
          ...item,
          loading: true
        }))
      }));
      withTimeout(
        (async () => {
          const entries = await listFiles(editorWorkspaceId, node.path);
          return hydrateExpandedNodes(editorWorkspaceId, toTreeNodes(entries), expandedPaths);
        })(),
        30000
      )
        .then((children) => {
          updateWorkspaceState(editorWorkspaceId, (state) => ({
            ...state,
            tree: updateTreeNode(state.tree, node.path, (item) => ({
              ...item,
              expanded: true,
              loading: false,
              children
            }))
          }));
        })
        .catch((error: unknown) => {
          updateWorkspaceState(editorWorkspaceId, (state) => ({
            ...state,
            treeError: getErrorMessage(error),
            tree: updateTreeNode(state.tree, node.path, (item) => ({
              ...item,
              loading: false
            }))
          }));
          handleRefreshTree();
        });
    },
    [editorWorkspaceId, handleRefreshTree, updateWorkspaceState]
  );

  const handleOpenFile = useCallback(
    (entry: FileTreeNode) => {
      if (!editorWorkspaceId || entry.type !== 'file') return;
      const existing = activeWorkspaceState.files.find(
        (file) => file.path === entry.path
      );
      if (existing) {
        updateWorkspaceState(editorWorkspaceId, (state) => ({
          ...state,
          activeFileId: existing.id
        }));
        return;
      }

      const fileId = createId();
      const isPdf = entry.path.toLowerCase().endsWith('.pdf');
      const isImage = isImagePath(entry.path);

      if (isPdf || isImage) {
        const previewFile: EditorFile = {
          id: fileId,
          name: entry.name,
          path: entry.path,
          language: isPdf ? 'pdf' : 'image',
          contents: '',
          dirty: false,
          kind: isPdf ? 'pdf' : 'image'
        };
        updateWorkspaceState(editorWorkspaceId, (state) => ({
          ...state,
          files: [...state.files, previewFile],
          activeFileId: fileId
        }));
        return;
      }

      // Show loading state by setting a temporary file
      const tempFile: EditorFile = {
        id: fileId,
        name: entry.name,
        path: entry.path,
        language: getLanguageFromPath(entry.path),
        contents: '',
        dirty: false,
        kind: 'text'
      };
      updateWorkspaceState(editorWorkspaceId, (state) => ({
        ...state,
        files: [...state.files, { ...tempFile, contents: '加载中...' }],
        activeFileId: fileId
      }));

      withTimeout(readFile(editorWorkspaceId, entry.path), 15000)
        .then((data) => {
          updateWorkspaceState(editorWorkspaceId, (state) => ({
            ...state,
            files: state.files.map((f) =>
              f.id === fileId
                ? { ...f, contents: data.contents }
                : f
            )
          }));
        })
        .catch((error: unknown) => {
          // Remove the temp file on error
          updateWorkspaceState(editorWorkspaceId, (state) => ({
            ...state,
            files: state.files.filter((f) => f.id !== fileId),
            activeFileId: state.files.length > 1 ? state.files[0].id : null
          }));
          setStatusMessage(
            `无法打开文件: ${getErrorMessage(error)}`
          );
        });
    },
    [editorWorkspaceId, activeWorkspaceState.files, updateWorkspaceState, setStatusMessage]
  );

  const handleFileChange = useCallback(
    (fileId: string, contents: string) => {
      if (!editorWorkspaceId) return;
      updateWorkspaceState(editorWorkspaceId, (state) => ({
        ...state,
        files: state.files.map((file) =>
          file.id === fileId ? { ...file, contents, dirty: true } : file
        )
      }));
    },
    [editorWorkspaceId, updateWorkspaceState]
  );

  const handleSaveFile = useCallback(
    async (fileId: string) => {
      if (!editorWorkspaceId) return;
      const file = activeWorkspaceState.files.find((item) => item.id === fileId);
      if (!file || file.kind !== 'text') return;
      setSavingFileId(fileId);
      try {
        await withTimeout(writeFile(editorWorkspaceId, file.path, file.contents), 15000);
        updateWorkspaceState(editorWorkspaceId, (state) => ({
          ...state,
          files: state.files.map((item) =>
            item.id === fileId ? { ...item, dirty: false } : item
          )
        }));
        setStatusMessage(SAVED_MESSAGE);
      } catch (error: unknown) {
        setStatusMessage(
          `保存失败: ${getErrorMessage(error)}`
        );
      } finally {
        setSavingFileId(null);
      }
    },
    [editorWorkspaceId, activeWorkspaceState.files, updateWorkspaceState, setStatusMessage]
  );

  const handleReloadFile = useCallback(
    async (fileId: string) => {
      if (!editorWorkspaceId) return;
      const file = activeWorkspaceState.files.find((item) => item.id === fileId);
      if (!file || file.kind !== 'text') return;
      try {
        const data = await withTimeout(readFile(editorWorkspaceId, file.path), 15000);
        updateWorkspaceState(editorWorkspaceId, (state) => ({
          ...state,
          files: state.files.map((item) =>
            item.id === fileId ? { ...item, contents: data.contents, dirty: false } : item
          )
        }));
        setStatusMessage('已重新加载文件。');
      } catch (error: unknown) {
        setStatusMessage(`重新加载失败: ${getErrorMessage(error)}`);
      }
    },
    [activeWorkspaceState.files, editorWorkspaceId, setStatusMessage, updateWorkspaceState]
  );

  const handleCloseFile = useCallback(
    (fileId: string) => {
      if (!editorWorkspaceId) return;
      updateWorkspaceState(editorWorkspaceId, (state) => {
        const fileIndex = state.files.findIndex((f) => f.id === fileId);
        const newFiles = state.files.filter((f) => f.id !== fileId);
        let newActiveFileId = state.activeFileId;

        // If closing the active file, select adjacent tab
        if (state.activeFileId === fileId) {
          if (newFiles.length === 0) {
            newActiveFileId = null;
          } else if (fileIndex >= newFiles.length) {
            newActiveFileId = newFiles[newFiles.length - 1].id;
          } else {
            newActiveFileId = newFiles[fileIndex].id;
          }
        }

        return {
          ...state,
          files: newFiles,
          activeFileId: newActiveFileId
        };
      });
    },
    [editorWorkspaceId, updateWorkspaceState]
  );

  const handleCreateFile = useCallback(
    async (parentPath: string, fileName: string) => {
      if (!editorWorkspaceId) return;
      const filePath = parentPath ? `${parentPath}/${fileName}` : fileName;
      try {
        await withTimeout(createFile(editorWorkspaceId, filePath), 15000);
        const newNode: FileTreeNode = {
          name: fileName,
          path: filePath,
          type: 'file',
          expanded: false,
          loading: false
        };
        updateWorkspaceState(editorWorkspaceId, (state) => ({
          ...state,
          tree: addTreeNode(state.tree, parentPath, newNode)
        }));
        setStatusMessage(`已创建文件: ${fileName}`);
      } catch (error: unknown) {
        setStatusMessage(`创建文件失败: ${getErrorMessage(error)}`);
      }
    },
    [editorWorkspaceId, updateWorkspaceState, setStatusMessage]
  );

  const handleCreateDirectory = useCallback(
    async (parentPath: string, dirName: string) => {
      if (!editorWorkspaceId) return;
      const dirPath = parentPath ? `${parentPath}/${dirName}` : dirName;
      try {
        await withTimeout(createDirectory(editorWorkspaceId, dirPath), 15000);
        const newNode: FileTreeNode = {
          name: dirName,
          path: dirPath,
          type: 'dir',
          expanded: false,
          loading: false,
          children: []
        };
        updateWorkspaceState(editorWorkspaceId, (state) => ({
          ...state,
          tree: addTreeNode(state.tree, parentPath, newNode)
        }));
        setStatusMessage(`已创建文件夹: ${dirName}`);
      } catch (error: unknown) {
        setStatusMessage(`创建文件夹失败: ${getErrorMessage(error)}`);
      }
    },
    [editorWorkspaceId, updateWorkspaceState, setStatusMessage]
  );

  const handleDeleteFile = useCallback(
    async (filePath: string) => {
      if (!editorWorkspaceId) return;
      try {
        await withTimeout(deleteFile(editorWorkspaceId, filePath), 15000);
        updateWorkspaceState(editorWorkspaceId, (state) => {
          // Close the file if it's open
          const newFiles = state.files.filter((f) => f.path !== filePath);
          let newActiveFileId = state.activeFileId;
          const deletedFile = state.files.find((f) => f.path === filePath);
          if (deletedFile && state.activeFileId === deletedFile.id) {
            newActiveFileId = newFiles.length > 0 ? newFiles[0].id : null;
          }
          return {
            ...state,
            files: newFiles,
            activeFileId: newActiveFileId,
            tree: removeTreeNode(state.tree, filePath)
          };
        });
        setStatusMessage(`已删除文件`);
      } catch (error: unknown) {
        setStatusMessage(`删除文件失败: ${getErrorMessage(error)}`);
      }
    },
    [editorWorkspaceId, updateWorkspaceState, setStatusMessage]
  );

  const handleDeleteDirectory = useCallback(
    async (dirPath: string) => {
      if (!editorWorkspaceId) return;
      try {
        await withTimeout(deleteDirectory(editorWorkspaceId, dirPath), 15000);
        updateWorkspaceState(editorWorkspaceId, (state) => {
          // Close any files that were in this directory
          const newFiles = state.files.filter((f) => !f.path.startsWith(dirPath + '/') && f.path !== dirPath);
          let newActiveFileId = state.activeFileId;
          const activeFile = state.files.find((f) => f.id === state.activeFileId);
          if (activeFile && (activeFile.path.startsWith(dirPath + '/') || activeFile.path === dirPath)) {
            newActiveFileId = newFiles.length > 0 ? newFiles[0].id : null;
          }
          return {
            ...state,
            files: newFiles,
            activeFileId: newActiveFileId,
            tree: removeTreeNode(state.tree, dirPath)
          };
        });
        setStatusMessage(`已删除文件夹`);
      } catch (error: unknown) {
        setStatusMessage(`删除文件夹失败: ${getErrorMessage(error)}`);
      }
    },
    [editorWorkspaceId, updateWorkspaceState, setStatusMessage]
  );

  return {
    savingFileId,
    handleRefreshTree,
    handleToggleDir,
    handleOpenFile,
    handleFileChange,
    handleSaveFile,
    handleReloadFile,
    handleCloseFile,
    handleCreateFile,
    handleCreateDirectory,
    handleDeleteFile,
    handleDeleteDirectory
  };
};
