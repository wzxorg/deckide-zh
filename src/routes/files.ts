import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { Hono } from 'hono';
import type { Workspace } from '../types.js';
import { MAX_FILE_SIZE, MAX_PDF_SIZE, DEFAULT_ROOT } from '../config.js';
import { createHttpError, handleError, readJson } from '../utils/error.js';
import { resolveSafePath, normalizeWorkspacePath } from '../utils/path.js';
import { requireWorkspace } from './workspaces.js';
import { sortFileEntries } from '../shared/utils-node.js';

const ASSET_CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.apng': 'image/apng',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.jpe': 'image/jpeg',
  '.jfif': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml'
};

function parseByteRange(rangeHeader: string | undefined, size: number): { start: number; end: number } | null {
  if (!rangeHeader) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) return null;
  const startText = match[1];
  const endText = match[2];
  if (!startText && !endText) return null;

  let start: number;
  let end: number;
  if (!startText) {
    const suffixLength = Number(endText);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return null;
    start = Math.max(size - suffixLength, 0);
    end = size - 1;
  } else {
    start = Number(startText);
    end = endText ? Math.min(Number(endText), size - 1) : size - 1;
    if (!Number.isFinite(start) || start < 0 || start > end || start >= size) return null;
  }

  return { start, end };
}

function mapFileEntry(entry: { name: string; isDirectory(): boolean }, normalizedBase: string) {
  const entryPath = normalizedBase ? `${normalizedBase}/${entry.name}` : entry.name;
  return {
    name: entry.name,
    path: entryPath,
    type: (entry.isDirectory() ? 'dir' : 'file') as 'dir' | 'file'
  };
}

export function createFileRouter(workspaces: Map<string, Workspace>) {
  const router = new Hono();

  router.get('/files', async (c) => {
    try {
      const workspaceId = c.req.query('workspaceId');
      if (!workspaceId) {
        throw createHttpError('workspaceId is required', 400);
      }
      const workspace = requireWorkspace(workspaces, workspaceId);
      const requestedPath = c.req.query('path') || '';
      const target = await resolveSafePath(workspace.path, requestedPath);
      const stats = await fs.stat(target).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') {
          throw createHttpError('Directory not found', 404);
        }
        throw error;
      });
      if (!stats.isDirectory()) {
        throw createHttpError('Path is not a directory', 400);
      }
      const entries = await fs.readdir(target, { withFileTypes: true });
      const normalizedBase = requestedPath.replace(/\\/g, '/');
      const mapped = entries.map((entry) => mapFileEntry(entry, normalizedBase));
      const sorted = sortFileEntries(mapped);
      return c.json(sorted);
    } catch (error) {
      return handleError(c, error);
    }
  });

  router.get('/preview', async (c) => {
    try {
      const rootInput = c.req.query('path') || DEFAULT_ROOT;
      const requestedPath = c.req.query('subpath') || '';
      const rootPath = normalizeWorkspacePath(rootInput);

      const target = await resolveSafePath(rootPath, requestedPath);
      const stats = await fs.stat(target);
      if (!stats.isDirectory()) {
        throw createHttpError('Path is not a directory', 400);
      }
      const entries = await fs.readdir(target, { withFileTypes: true });
      const normalizedBase = String(requestedPath || '').replace(/\\/g, '/');
      const mapped = entries.map((entry) => mapFileEntry(entry, normalizedBase));
      const sorted = sortFileEntries(mapped);
      return c.json(sorted);
    } catch (error) {
      return handleError(c, error);
    }
  });

  router.get('/asset', async (c) => {
    try {
      const workspaceId = c.req.query('workspaceId');
      if (!workspaceId) {
        throw createHttpError('workspaceId is required', 400);
      }
      const requestedPath = c.req.query('path');
      if (!requestedPath) {
        throw createHttpError('path is required', 400);
      }
      const workspace = requireWorkspace(workspaces, workspaceId);
      const target = await resolveSafePath(workspace.path, requestedPath);
      let stats;
      try {
        stats = await fs.stat(target);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          throw createHttpError('Asset not found', 404);
        }
        throw error;
      }
      if (!stats.isFile()) {
        throw createHttpError('Path is not a file', 400);
      }
      if (stats.size > MAX_FILE_SIZE) {
        throw createHttpError(`File too large (${Math.round(stats.size / 1024 / 1024)}MB). Maximum size is ${Math.round(MAX_FILE_SIZE / 1024 / 1024)}MB.`, 413);
      }
      const contentType = ASSET_CONTENT_TYPES[path.extname(target).toLowerCase()];
      if (!contentType) {
        throw createHttpError('Unsupported asset type', 415);
      }
      const data = await fs.readFile(target);
      const headers: Record<string, string> = {
        'Content-Type': contentType,
        'Content-Length': String(data.byteLength),
        'Cache-Control': 'private, max-age=60',
        'X-Content-Type-Options': 'nosniff'
      };
      if (contentType === 'image/svg+xml') {
        headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
      }
      return c.body(data, 200, headers);
    } catch (error) {
      return handleError(c, error);
    }
  });

  router.get('/pdf', async (c) => {
    try {
      const workspaceId = c.req.query('workspaceId');
      if (!workspaceId) {
        throw createHttpError('workspaceId is required', 400);
      }
      const requestedPath = c.req.query('path');
      if (!requestedPath) {
        throw createHttpError('path is required', 400);
      }
      const workspace = requireWorkspace(workspaces, workspaceId);
      const target = await resolveSafePath(workspace.path, requestedPath);
      const stats = await fs.stat(target).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') {
          throw createHttpError('PDF not found', 404);
        }
        throw error;
      });
      if (!stats.isFile()) {
        throw createHttpError('Path is not a file', 400);
      }
      if (path.extname(target).toLowerCase() !== '.pdf') {
        throw createHttpError('Only PDF files are supported', 415);
      }
      if (stats.size > MAX_PDF_SIZE) {
        throw createHttpError(`PDF too large. Maximum size is ${Math.round(MAX_PDF_SIZE / 1024 / 1024)}MB.`, 413);
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/pdf',
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, max-age=60',
        'Content-Disposition': 'inline',
        'X-Content-Type-Options': 'nosniff'
      };
      const rangeHeader = c.req.header('range');
      const range = parseByteRange(rangeHeader, stats.size);
      if (rangeHeader && !range) {
        return c.body(null, 416, { 'Content-Range': `bytes */${stats.size}` });
      }
      if (range) {
        headers['Content-Range'] = `bytes ${range.start}-${range.end}/${stats.size}`;
        headers['Content-Length'] = String(range.end - range.start + 1);
        const stream = createReadStream(target, { start: range.start, end: range.end });
        return new Response(Readable.toWeb(stream) as ReadableStream, { status: 206, headers });
      }
      headers['Content-Length'] = String(stats.size);
      const stream = createReadStream(target);
      return new Response(Readable.toWeb(stream) as ReadableStream, { status: 200, headers });
    } catch (error) {
      return handleError(c, error);
    }
  });

  router.get('/file', async (c) => {
    try {
      const workspaceId = c.req.query('workspaceId');
      if (!workspaceId) {
        throw createHttpError('workspaceId is required', 400);
      }
      const workspace = requireWorkspace(workspaces, workspaceId);
      const target = await resolveSafePath(workspace.path, c.req.query('path') || '');
      const stats = await fs.stat(target);
      if (stats.size > MAX_FILE_SIZE) {
        throw createHttpError(`File too large (${Math.round(stats.size / 1024 / 1024)}MB). Maximum size is ${Math.round(MAX_FILE_SIZE / 1024 / 1024)}MB.`, 413);
      }
      const contents = await fs.readFile(target, 'utf8');
      return c.json({ path: c.req.query('path'), contents });
    } catch (error) {
      return handleError(c, error);
    }
  });

  router.put('/file', async (c) => {
    try {
      const body = await readJson<{
        workspaceId?: string;
        path?: string;
        contents?: string;
      }>(c);
      const workspaceId = body?.workspaceId;
      if (!workspaceId) {
        throw createHttpError('workspaceId is required', 400);
      }
      const workspace = requireWorkspace(workspaces, workspaceId);
      const target = await resolveSafePath(workspace.path, body?.path || '');
      const contents = body?.contents ?? '';
      const contentSize = Buffer.byteLength(contents, 'utf8');
      if (contentSize > MAX_FILE_SIZE) {
        throw createHttpError(`Content size exceeds maximum allowed size of ${Math.round(MAX_FILE_SIZE / 1024 / 1024)}MB`, 413);
      }
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, contents, 'utf8');
      return c.json({ path: body?.path, saved: true });
    } catch (error) {
      return handleError(c, error);
    }
  });

  // Create new file
  router.post('/file', async (c) => {
    try {
      const body = await readJson<{
        workspaceId?: string;
        path?: string;
        contents?: string;
      }>(c);
      const workspaceId = body?.workspaceId;
      if (!workspaceId) {
        throw createHttpError('workspaceId is required', 400);
      }
      if (!body?.path) {
        throw createHttpError('path is required', 400);
      }
      const workspace = requireWorkspace(workspaces, workspaceId);
      const target = await resolveSafePath(workspace.path, body.path);

      // Check if file already exists
      try {
        await fs.access(target);
        throw createHttpError('File already exists', 409);
      } catch (err: unknown) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
          throw err;
        }
      }

      const contents = body?.contents ?? '';
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, contents, 'utf8');
      return c.json({ path: body.path, created: true });
    } catch (error) {
      return handleError(c, error);
    }
  });

  // Delete file
  router.delete('/file', async (c) => {
    try {
      const workspaceId = c.req.query('workspaceId');
      if (!workspaceId) {
        throw createHttpError('workspaceId is required', 400);
      }
      const filePath = c.req.query('path');
      if (!filePath) {
        throw createHttpError('path is required', 400);
      }
      const workspace = requireWorkspace(workspaces, workspaceId);
      const target = await resolveSafePath(workspace.path, filePath);

      const stats = await fs.stat(target);
      if (stats.isDirectory()) {
        throw createHttpError('Path is a directory, use DELETE /dir instead', 400);
      }

      await fs.unlink(target);
      return c.json({ path: filePath, deleted: true });
    } catch (error) {
      return handleError(c, error);
    }
  });

  // Create directory
  router.post('/dir', async (c) => {
    try {
      const body = await readJson<{
        workspaceId?: string;
        path?: string;
      }>(c);
      const workspaceId = body?.workspaceId;
      if (!workspaceId) {
        throw createHttpError('workspaceId is required', 400);
      }
      if (!body?.path) {
        throw createHttpError('path is required', 400);
      }
      const workspace = requireWorkspace(workspaces, workspaceId);
      const target = await resolveSafePath(workspace.path, body.path);

      // Check if already exists
      try {
        await fs.access(target);
        throw createHttpError('Directory already exists', 409);
      } catch (err: unknown) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
          throw err;
        }
      }

      await fs.mkdir(target, { recursive: true });
      return c.json({ path: body.path, created: true });
    } catch (error) {
      return handleError(c, error);
    }
  });

  // Delete directory
  router.delete('/dir', async (c) => {
    try {
      const workspaceId = c.req.query('workspaceId');
      if (!workspaceId) {
        throw createHttpError('workspaceId is required', 400);
      }
      const dirPath = c.req.query('path');
      if (!dirPath) {
        throw createHttpError('path is required', 400);
      }
      const workspace = requireWorkspace(workspaces, workspaceId);
      const target = await resolveSafePath(workspace.path, dirPath);

      const stats = await fs.stat(target);
      if (!stats.isDirectory()) {
        throw createHttpError('Path is not a directory', 400);
      }

      await fs.rm(target, { recursive: true });
      return c.json({ path: dirPath, deleted: true });
    } catch (error) {
      return handleError(c, error);
    }
  });

  return router;
}
