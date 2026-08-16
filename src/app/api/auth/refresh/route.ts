import { NextResponse } from 'next/server';
import { withPublic } from '@/server/auth/guard';
import { refresh } from '@/server/auth/service';
import { setAuthCookies, newCsrfToken } from '@/server/auth/cookies';
import { validateCsrf } from '@/server/auth/csrf';
import { REFRESH_TOKEN_COOKIE } from '@/lib/constants';
import { getRequestMeta } from '@/server/http/request';
import { unauthorized, forbidden } from '@/server/http/response';

/**
 * POST /api/auth/refresh — exchange the refresh cookie for a new token pair.
 *
 * Public (no access token required — the whole point is that the access token
 * has expired), but **CSRF-protected**, because it authenticates purely from a
 * cookie the browser attaches automatically. Without the double-submit check,
 * any site could silently mint fresh tokens for a logged-in visitor.
 *
 * The old refresh token is revoked as part of `refresh()` — replaying it after
 * this call returns 401.
 */
export const POST = withPublic(async (req) => {
  if (!validateCsrf(req)) {
    return forbidden('CSRF token missing or invalid');
  }

  const refreshToken = req.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  if (!refreshToken) {
    return unauthorized('Your session has expired. Please log in again.');
  }

  const result = await refresh(refreshToken, getRequestMeta(req));
  const csrfToken = newCsrfToken();

  const res = NextResponse.json({
    success: true as const,
    message: 'Session refreshed',
    data: {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      csrfToken,
      user: result.user,
    },
  });

  setAuthCookies(res, {
    accessToken: result.accessToken,
    accessMaxAge: result.expiresIn,
    refreshToken: result.refreshToken,
    refreshMaxAge: result.refreshExpiresIn,
    csrfToken,
  });

  return res;
});
