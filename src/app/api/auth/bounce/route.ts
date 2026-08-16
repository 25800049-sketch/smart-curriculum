import { NextResponse, type NextRequest } from 'next/server';
import { withPublic } from '@/server/auth/guard';
import { refresh } from '@/server/auth/service';
import { setAuthCookies, clearAuthCookies } from '@/server/auth/cookies';
import { REFRESH_TOKEN_COOKIE } from '@/lib/constants';
import { getRequestMeta } from '@/server/http/request';

/**
 * GET /api/auth/bounce — silently refresh the session for a full page load,
 * then continue to `next`.
 *
 * ## The bug this fixes
 *
 * `sca_logged_in` outlives the 15-minute access token on purpose (7 days, same
 * as the refresh token) — see `cookies.ts`. That is fine for *fetch* calls,
 * because `lib/api-client.ts` catches a 401 and refreshes transparently. It is
 * not fine for a plain **page navigation**: a server component has no fetch
 * interceptor, so `requireUser()` just sees an expired token and redirects to
 * `/login` — where `proxy.ts` sees the still-valid marker cookie and redirects
 * straight back to `/dashboard`. Neither side can break the cycle, because
 * Server Components cannot set cookies, so the stale marker is never cleared.
 * The browser reports this as `ERR_TOO_MANY_REDIRECTS`.
 *
 * `proxy.ts` now detects an expired access token *before* that cycle starts and
 * sends the browser here instead of straight to the destination. A route
 * handler — unlike a Server Component — is allowed to set cookies, so this is
 * the one place that can actually resolve the mismatch: mint a fresh token pair
 * and continue, or clear the stale marker and go to `/login` for real.
 *
 * No CSRF check: this only ever refreshes the caller's *own* already-valid
 * session (the effect is identical to what `api-client.ts` already does
 * silently on every 401), and the new token cannot be read by a third-party
 * page — `Set-Cookie` on a cross-origin response is not visible to the page
 * that triggered it. There is nothing here for CSRF to protect against.
 */
export const GET = withPublic(async (req: NextRequest) => {
  const rawNext = req.nextUrl.searchParams.get('next') || '/dashboard';
  // Only ever redirect within this app — an absolute or protocol-relative
  // value here would make this an open redirect.
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard';

  const refreshToken = req.cookies.get(REFRESH_TOKEN_COOKIE)?.value;

  if (!refreshToken) {
    const res = NextResponse.redirect(
      new URL(`/login?next=${encodeURIComponent(next)}`, req.url),
    );
    clearAuthCookies(res);
    return res;
  }

  try {
    const result = await refresh(refreshToken, getRequestMeta(req));

    const res = NextResponse.redirect(new URL(next, req.url));
    setAuthCookies(res, {
      accessToken: result.accessToken,
      accessMaxAge: result.expiresIn,
      refreshToken: result.refreshToken,
      refreshMaxAge: result.refreshExpiresIn,
    });
    return res;
  } catch {
    // Refresh token expired, revoked, or reused — the session is genuinely
    // over. Clearing the marker here is what breaks the redirect loop: without
    // it, `/login` would see `sca_logged_in=1` and bounce straight back.
    const res = NextResponse.redirect(
      new URL(`/login?next=${encodeURIComponent(next)}`, req.url),
    );
    clearAuthCookies(res);
    return res;
  }
});
