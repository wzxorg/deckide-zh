import { CLAUDE_UI_PORT, STORAGE_KEY_WEBVIEWS_PREFIX } from '../constants';

export function getClaudeUiUrl(): string {
  return `${window.location.protocol}//${window.location.hostname}:${CLAUDE_UI_PORT}`;
}

export function getWebViewStorageKey(workspaceId: string): string {
  return `${STORAGE_KEY_WEBVIEWS_PREFIX}${workspaceId}`;
}
