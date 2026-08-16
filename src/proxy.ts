import { NextResponse, type NextRequest } from 'next/server';
import { LOGGED_IN_COOKIE, ACCESS_TOKEN_COOKIE } from '@/lib/constants';
import { verifyAccessToken } from '@/server/auth/tokens';

/**
 * Route-level redirects, run before any page renders.
 *
 * NOTE: in Next.js 16 the `middleware.ts` convention was renamed to `proxy.ts`
 * and the exported function to `proxy`. Same behaviour, new names.
 *
 * ## Why this still avoids the database
 *
 * This is deliberately *not* where full authorization happens — that stays in
 * `requireUser()` (server components) and `withAuth()` (API routes), both of
 * which validate the session against Mongo. Here we only verify the access
 * token's **signature and expiry** via `verifyAccessToken`, which is pure HMAC
 * arithmetic (`jose`, no I/O) — cheap enough to run on every request, and it
 * catches the one case a bare cookie-presence check cannot: a token that has
 * gone stale since it was issued.
 *
 * That distinction is what fixes a real bug this app used to have. The
 * `sca_logged_in` marker outlives the 15-minute access token on purpose (see
 * `cookies.ts`) — fine for `fetch` calls, which `lib/api-client.ts` refreshes
 * transparently on a 401. But a plain page navigation has no such interceptor:
 * once the access token expired, `requireUser()` would redirect to `/login`,
 * where this file — checking only the marker — would see "logged in" and
 * bounce straight back to `/dashboard`. Neither side could break the cycle,
 * because a Server Component cannot clear cookies. The browser reported it as
 * `ERR_TOO_MANY_REDIRECTS`.
 *
 * Now an expired-but-marked visitor is sent through `/api/auth/bounce` — a
 * route handler, which *can* set cookies — to either mint a fresh token pair
 * silently and continue, or clear the stale marker and land on a real `/login`.
 */

/** Signed-out visitors are redirected away from these prefixes. */
const PROTECTED_PREFIXES = [
  '/dashboard',
  '/timetable',
  '/planner',
  '/attendance',
  '/analytics',
  '/admin',
  '/settings',
];

/** Signed-in visitors are redirected away from these. */
const AUTH_PAGES = ['/login', '/forgot-password'];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const destination = pathname + search;

  const hasMarker = request.cookies.get(LOGGED_IN_COOKIE)?.value === '1';
  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;

  // Only checked when it matters — an anonymous visitor (no marker at all)
  // never needs this, so the common cold-request case pays for it once.
  const hasValidAccessToken =
    hasMarker && !!accessToken && (await verifyAccessToken(accessToken)) !== null;

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (isProtected) {
    if (!hasMarker) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      // Preserve the destination so the user lands where they meant to go.
      // This is what makes a QR scan work end-to-end for a signed-out
      // student: they scan, get bounced to login, and return to
      // /attend/<token> afterwards.
      url.search = `?next=${encodeURIComponent(destination)}`;
      return NextResponse.redirect(url);
    }

    if (!hasValidAccessToken) {
      // Marked as logged in, but the access token is missing or stale —
      // refresh silently rather than either serving a page that will 401 on
      // its first data fetch, or bouncing to a login screen the user doesn't
      // need to see.
      const url = request.nextUrl.clone();
      url.pathname = '/api/auth/bounce';
      url.search = `?next=${encodeURIComponent(destination)}`;
      return NextResponse.redirect(url);
    }
  }

  if (AUTH_PAGES.includes(pathname)) {
    if (hasMarker && hasValidAccessToken) {
      const url = request.nextUrl.clone();
      url.pathname = '/dashboard';
      url.search = '';
      return NextResponse.redirect(url);
    }

    if (hasMarker && !hasValidAccessToken) {
      // Same silent-refresh path, so a stale token doesn't flash the login
      // form at someone who is, functionally, still signed in.
      const url = request.nextUrl.clone();
      url.pathname = '/api/auth/bounce';
      url.search = '?next=%2Fdashboard';
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  /**
   * Without a matcher this would run on every static asset too. We exclude
   * Next's internals, the API (which guards itself and must return JSON 401s,
   * not HTML redirects), and anything that looks like a file. The exclusion
   * also means requests to `/api/auth/bounce` itself never re-enter this
   * function — nothing to worry about there recursing.
   *
   * `/attend/:token` is intentionally NOT protected here — the page itself
   * handles the signed-out case so the scanner sees a real explanation rather
   * than a bare login form.
   */
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
