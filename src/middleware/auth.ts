import type { MiddlewareHandler } from 'hono';
import crypto from 'node:crypto';
import { getBasicAuthCredentials } from '../config.js';

// WebSocket token management
const WS_TOKEN_TTL_MS = 30 * 1000; // 30 seconds
const wsTokens = new Map<string, number>(); // token -> expiry timestamp

// Cleanup expired tokens periodically
setInterval(() => {
  const now = Date.now();
  for (const [token, expiry] of wsTokens.entries()) {
    if (now > expiry) {
      wsTokens.delete(token);
    }
  }
}, 10000).unref();

/**
 * Generate a one-time WebSocket token
 */
export function generateWsToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  wsTokens.set(token, Date.now() + WS_TOKEN_TTL_MS);
  return token;
}

/**
 * Validate and consume a WebSocket token
 */
export function validateWsToken(token: string): boolean {
  const expiry = wsTokens.get(token);
  if (!expiry) {
    return false;
  }
  wsTokens.delete(token); // One-time use
  return Date.now() <= expiry;
}

/**
 * Check if Basic Auth is enabled
 */
export function isBasicAuthEnabled(): boolean {
  const { username, password } = getBasicAuthCredentials();
  return Boolean(username && password);
}

function timingSafeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) {
    // Dummy comparison to prevent length-based timing leak
    crypto.timingSafeEqual(aBuf, aBuf);
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function verifyBasicAuthHeader(header: string | undefined): boolean {
  const { username, password } = getBasicAuthCredentials();
  if (!username || !password) {
    return true;
  }
  if (!header || !/^Basic /i.test(header)) {
    return false;
  }
  const credentials = Buffer.from(header.slice('Basic '.length), 'base64').toString('utf8');
  const colonIndex = credentials.indexOf(':');
  if (colonIndex === -1) {
    return false;
  }
  const inputUsername = credentials.substring(0, colonIndex);
  const inputPassword = credentials.substring(colonIndex + 1);
  return timingSafeEqual(inputUsername, username) && timingSafeEqual(inputPassword, password);
}

export const basicAuthMiddleware: MiddlewareHandler = async (c, next) => {
  if (c.req.path === '/health' || c.req.method === 'OPTIONS') {
    return next();
  }
  if (!isBasicAuthEnabled()) {
    return next();
  }
  if (!verifyBasicAuthHeader(c.req.header('authorization'))) {
    c.header('WWW-Authenticate', 'Basic realm="Deck IDE"');
    return c.text('Unauthorized', 401);
  }
  return next();
};

export function verifyWebSocketAuth(req: import('http').IncomingMessage): boolean {
  if (!isBasicAuthEnabled()) {
    return true;
  }

  // Check for token in query string first
  const url = new URL(req.url || '', 'http://localhost');
  const token = url.searchParams.get('token');
  if (token && validateWsToken(token)) {
    return true;
  }

  // Fall back to Basic Auth header
  return verifyBasicAuthHeader(req.headers.authorization);
}
