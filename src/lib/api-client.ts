'use client';

import { CSRF_HEADER, CSRF_TOKEN_COOKIE } from './constants';
import type { ApiResult } from './types';

/**
 * Browser-side API client.
 *
 * Three jobs beyond plain `fetch`:
 *  1. Attach the CSRF header on every mutation, read back out of the cookie the
 *     server set (the double-submit half we control).
 *  2. Transparently retry once through `/api/auth/refresh` on a 401, so a
 *     15-minute access token expiring mid-session is invisible to the user.
 *  3. Unwrap the uniform envelope into a value or a thrown `ApiClientError`.
 */

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

function readCookie(name: string): string | null {
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}=([^;]*)`),
  );
  return match ? decodeURIComponent(match[1]) : null;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Single-flight refresh.
 *
 * Without this, a page that fires five requests at once on an expired token
 * would trigger five concurrent refreshes — and since refresh *rotates* the
 * token, four of them would present an already-revoked value and fail. Sharing
 * one in-flight promise means exactly one rotation happens.
 */
let refreshInFlight: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const csrf = readCookie(CSRF_TOKEN_COOKIE);
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: csrf ? { [CSRF_HEADER]: csrf } : {},
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      // Clear on the next tick so concurrent callers all observe this result.
      setTimeout(() => {
        refreshInFlight = null;
      }, 0);
    }
  })();

  return refreshInFlight;
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  /** Internal — prevents an infinite refresh loop. */
  _isRetry?: boolean;
}

export async function apiFetch<T>(
  path: string,
  { body, _isRetry, ...init }: RequestOptions = {},
): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();

  const headers = new Headers(init.headers);
  if (body !== undefined) headers.set('content-type', 'application/json');

  if (!SAFE_METHODS.has(method)) {
    const csrf = readCookie(CSRF_TOKEN_COOKIE);
    if (csrf) headers.set(CSRF_HEADER, csrf);
  }

  const res = await fetch(path, {
    ...init,
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  // 401 means the access token lapsed. Rotate and replay once.
  if (res.status === 401 && !_isRetry && !path.startsWith('/api/auth/refresh')) {
    if (await refreshSession()) {
      return apiFetch<T>(path, { ...init, body, _isRetry: true });
    }
    // Refresh failed — the session is genuinely gone.
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    throw new ApiClientError('Session expired', 401, 'SESSION_EXPIRED');
  }

  let payload: ApiResult<T>;
  try {
    payload = (await res.json()) as ApiResult<T>;
  } catch {
    throw new ApiClientError(
      `Server returned an unreadable response (${res.status})`,
      res.status,
    );
  }

  if (!payload.success) {
    throw new ApiClientError(payload.message, res.status, payload.code);
  }

  return payload.data;
}

export const api = {
  get: <T>(path: string, init?: RequestOptions) => apiFetch<T>(path, init),
  post: <T>(path: string, body?: unknown, init?: RequestOptions) =>
    apiFetch<T>(path, { ...init, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown, init?: RequestOptions) =>
    apiFetch<T>(path, { ...init, method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown, init?: RequestOptions) =>
    apiFetch<T>(path, { ...init, method: 'PUT', body }),
  delete: <T>(path: string, init?: RequestOptions) =>
    apiFetch<T>(path, { ...init, method: 'DELETE' }),
};
