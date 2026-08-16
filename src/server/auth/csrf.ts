import type { NextRequest } from 'next/server';
import crypto from 'crypto';
import { CSRF_TOKEN_COOKIE, CSRF_HEADER } from '@/lib/constants';

/**
 * Double-submit cookie CSRF check, ported from pms-api `guards/csrf.guard.ts`.
 *
 * Why it works: the same-origin policy lets a malicious page *send* our cookies
 * on a cross-site request, but never *read* them. So requiring the cookie's
 * value to also appear in a custom header proves the caller could read the
 * cookie — i.e. is running on our origin.
 *
 * Applied to cookie-authenticated endpoints only (`/api/auth/refresh`,
 * `/api/auth/logout`). Bearer-token endpoints are already immune, because a
 * cross-site page has no way to obtain the access token.
 */
export function validateCsrf(req: NextRequest): boolean {
  const cookieToken = req.cookies.get(CSRF_TOKEN_COOKIE)?.value;
  const headerToken = req.headers.get(CSRF_HEADER);

  if (!cookieToken || !headerToken) return false;

  // timingSafeEqual throws on length mismatch, so compare lengths first. The
  // length itself is not a secret (both are UUIDs), so this leaks nothing.
  if (cookieToken.length !== headerToken.length) return false;

  return crypto.timingSafeEqual(
    Buffer.from(cookieToken),
    Buffer.from(headerToken),
  );
}
