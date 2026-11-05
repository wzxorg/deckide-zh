/**
 * Application-wide constants
 */

// API configuration
export const API_BASE = import.meta.env.VITE_API_BASE || '';
export const DEFAULT_ROOT_FALLBACK = import.meta.env.VITE_DEFAULT_ROOT || '';

// UI messages
export const MESSAGE_SAVED = '已保存。';
export const MESSAGE_WORKSPACE_FETCH_ERROR = '无法获取工作区';
export const MESSAGE_DECK_FETCH_ERROR = '无法获取终端组';
export const MESSAGE_TERMINAL_FETCH_ERROR = '无法获取终端';
export const MESSAGE_WORKSPACE_ADD_ERROR = '无法添加工作区';
export const MESSAGE_DECK_CREATE_ERROR = '创建终端组失败';
export const MESSAGE_TERMINAL_START_ERROR = '无法启动终端';
export const MESSAGE_FILE_OPEN_ERROR = '无法打开文件';
export const MESSAGE_SAVE_ERROR = '保存失败';
export const MESSAGE_PATH_REQUIRED = '请输入路径。';
export const MESSAGE_DUPLICATE_WORKSPACE = '无法添加相同路径的工作区。';
export const MESSAGE_WORKSPACE_REQUIRED = '请先添加工作区，再创建终端组。';
export const MESSAGE_SELECT_WORKSPACE = '请选择工作区。';
export const MESSAGE_SELECT_DECK = '请选择终端组。';

// Timing constants
export const SAVED_MESSAGE_TIMEOUT = 2000;

// Language mapping
export const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  js: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  json: 'json',
  md: 'markdown',
  css: 'css',
  html: 'html',
  yml: 'yaml',
  yaml: 'yaml',
  sh: 'shell',
  ps1: 'powershell',
  py: 'python',
  go: 'go',
  rs: 'rust'
};

// Editor configuration
export const EDITOR_FONT_FAMILY = '"JetBrains Mono", "Cascadia Code", Consolas, "Courier New", monospace';
export const EDITOR_FONT_SIZE = 14;

// Terminal configuration
export const TERMINAL_FONT_FAMILY = '"Cascadia Code", "JetBrains Mono", "Consolas", "Menlo", monospace';
export const TERMINAL_FONT_SIZE = 13;
export const TERMINAL_BACKGROUND_COLOR = '#000000';
export const TERMINAL_FOREGROUND_COLOR = '#ffffff';

// Local storage keys
export const STORAGE_KEY_THEME = 'deck-theme';
export const STORAGE_KEY_SIDEBAR_WIDTH = 'deck-sidebar-width';
export const STORAGE_KEY_WEBVIEWS_PREFIX = 'deck-webviews:';

// Claude UI embedded view
export const CLAUDE_UI_PORT = 8880;
