import { CLAUDE_UI_PORT, STORAGE_KEY_WEBVIEWS_PREFIX } from '../constants';

export function getClaudeUiUrl(cwd?: string | null): string {
  const base = `${window.location.protocol}//${window.location.hostname}:${CLAUDE_UI_PORT}`;
  if (!cwd) return base;
  return `${base}/?cwd=${encodeURIComponent(cwd)}`;
}

export function getWebViewStorageKey(workspaceId: string): string {
  return `${STORAGE_KEY_WEBVIEWS_PREFIX}${workspaceId}`;
}
