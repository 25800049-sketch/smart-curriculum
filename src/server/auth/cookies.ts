import type { NextResponse } from 'next/server';
import crypto from 'crypto';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  LOGGED_IN_COOKIE,
  REFRESH_COOKIE_PATH,
} from '@/lib/constants';

export {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  CSRF_HEADER,
  LOGGED_IN_COOKIE,
} from '@/lib/constants';

/**
 * Cookie scheme, adapted from pms-api `src/auth/utils/cookie.utils.ts`.
 *
 * pms-api ships three cookies; we ship four, because pms-api's frontend is a
 * separate SPA that can hold the access token in memory and attach it as a
 * bearer header. Here the *server* renders the sidebar and dashboards, so it
 * needs to authenticate a plain document request — which only a cookie can do.
 *
 *   sca_access_token — HttpOnly, path `/`. Short-lived JWT. Read by server
 *                      components and by API routes when no bearer header is
 *                      present.
 *   sca_refresh_token — HttpOnly, path `/api/auth`. The narrow path means this
 *                      long-lived credential is not attached to ordinary page
 *                      or API traffic at all, shrinking its exposure.
 *   csrf-token       — readable by JS; echoed back as `x-csrf-token`.
 *   sca_logged_in    — contentless marker read by `proxy.ts`.
 *
 * Because cookie auth is now possible, CSRF protection is mandatory on every
 * cookie-authenticated mutation — see `guard.ts`.
 */

const isProduction = () => process.env.NODE_ENV === 'production';

/**
 * In production the app may be served from a different origin than the one that
 * set the cookie, which requires `sameSite: 'none'` — and browsers only honour
 * that alongside `secure: true`. Over plain http in dev, `none` would be
 * rejected outright, so we fall back to `lax`.
 */
const sameSite = (): 'lax' | 'none' => (isProduction() ? 'none' : 'lax');

export interface AuthCookieInput {
  accessToken: string;
  accessMaxAge: number;
  refreshToken: string;
  refreshMaxAge: number;
  /**
   * Pass a token minted with `newCsrfToken()` when the response body must echo
   * it — `NextResponse.json()` serializes immediately, so the value has to
   * exist before the body is constructed. Omit to have one generated here.
   */
  csrfToken?: string;
}

export function newCsrfToken(): string {
  return crypto.randomUUID();
}

/** Sets all four cookies. Returns the CSRF token that was written. */
export function setAuthCookies(
  res: NextResponse,
  {
    accessToken,
    accessMaxAge,
    refreshToken,
    refreshMaxAge,
    csrfToken: providedCsrf,
  }: AuthCookieInput,
): string {
  res.cookies.set(ACCESS_TOKEN_COOKIE, accessToken, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: sameSite(),
    path: '/',
    maxAge: accessMaxAge,
  });

  res.cookies.set(REFRESH_TOKEN_COOKIE, refreshToken, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: sameSite(),
    path: REFRESH_COOKIE_PATH,
    maxAge: refreshMaxAge,
  });

  const csrfToken = providedCsrf ?? newCsrfToken();
  res.cookies.set(CSRF_TOKEN_COOKIE, csrfToken, {
    httpOnly: false, // must be readable by JS to be echoed back as a header
    secure: isProduction(),
    sameSite: sameSite(),
    path: '/',
    maxAge: refreshMaxAge,
  });

  // Deliberately outlives the access token: it tracks "has a session", not
  // "has a valid access token", so proxy.ts won't bounce a user to /login
  // mid-session just because their 15-minute JWT lapsed.
  res.cookies.set(LOGGED_IN_COOKIE, '1', {
    httpOnly: false,
    secure: isProduction(),
    sameSite: sameSite(),
    path: '/',
    maxAge: refreshMaxAge,
  });

  return csrfToken;
}

/** Issue a CSRF token alone — backs `GET /api/auth/csrf`, called before login. */
export function setCsrfCookie(
  res: NextResponse,
  maxAgeSeconds: number,
  providedToken?: string,
): string {
  const csrfToken = providedToken ?? newCsrfToken();
  res.cookies.set(CSRF_TOKEN_COOKIE, csrfToken, {
    httpOnly: false,
    secure: isProduction(),
    sameSite: sameSite(),
    path: '/',
    maxAge: maxAgeSeconds,
  });
  return csrfToken;
}

/**
 * Clear every auth cookie. The `path` must match the one used when setting,
 * or the browser silently keeps the original cookie.
 */
export function clearAuthCookies(res: NextResponse): void {
  const base = { secure: isProduction(), sameSite: sameSite(), maxAge: 0 } as const;

  res.cookies.set(ACCESS_TOKEN_COOKIE, '', { ...base, httpOnly: true, path: '/' });
  res.cookies.set(REFRESH_TOKEN_COOKIE, '', {
    ...base,
    httpOnly: true,
    path: REFRESH_COOKIE_PATH,
  });
  res.cookies.set(CSRF_TOKEN_COOKIE, '', { ...base, httpOnly: false, path: '/' });
  res.cookies.set(LOGGED_IN_COOKIE, '', { ...base, httpOnly: false, path: '/' });
}
