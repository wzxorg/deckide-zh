import { API_BASE } from '../constants';

function getDirname(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  const index = normalized.lastIndexOf('/');
  return index === -1 ? '' : normalized.slice(0, index);
}

function normalizeRelativePath(input: string): string {
  const parts: string[] = [];
  for (const segment of input.replace(/\\/g, '/').split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (parts.length === 0) return '';
      parts.pop();
      continue;
    }
    parts.push(segment);
  }
  return parts.join('/');
}

export function resolveMarkdownImageUrl(
  src: string | undefined,
  workspaceId: string | null,
  filePath: string
): string | undefined {
  if (!src) return src;
  if (/^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith('//')) return src;
  if (!workspaceId) return src;

  const match = src.match(/^([^?#]*)(.*)$/);
  const pathPart = match?.[1] ?? src;
  const suffix = match?.[2] ?? '';
  if (!pathPart || pathPart.startsWith('#')) return src;

  let decodedPath = pathPart;
  try {
    decodedPath = decodeURIComponent(pathPart);
  } catch {
    decodedPath = pathPart;
  }

  const relativePath = decodedPath.startsWith('/')
    ? normalizeRelativePath(decodedPath)
    : normalizeRelativePath(`${getDirname(filePath)}/${decodedPath}`);
  if (!relativePath) return src;

  const querySuffix = suffix.startsWith('?') ? `&${suffix.slice(1)}` : suffix;
  const params = `workspaceId=${encodeURIComponent(workspaceId)}&path=${encodeURIComponent(relativePath)}`;
  return `${API_BASE}/api/asset?${params}${querySuffix}`;
}
