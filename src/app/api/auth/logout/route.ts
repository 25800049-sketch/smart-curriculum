import { NextResponse } from 'next/server';
import { withAuth } from '@/server/auth/guard';
import { logout } from '@/server/auth/service';
import { clearAuthCookies } from '@/server/auth/cookies';
import { getRequestMeta } from '@/server/http/request';

/**
 * POST /api/auth/logout — revoke the current session.
 *
 * Revocation happens server-side in `sca_sessions`, so the still-unexpired
 * access token is dead the moment this returns: `guard.ts` resolves every
 * request's `sessionId` against a live row. Clearing the cookies is just
 * housekeeping, not the security boundary.
 *
 * CSRF is enforced automatically by `withAuth` for cookie-authenticated
 * mutations.
 */
export const POST = withAuth(async (req, _ctx, auth) => {
  await logout(auth.sessionId, auth.id, getRequestMeta(req));

  const res = NextResponse.json({
    success: true as const,
    message: 'Signed out',
    data: null,
  });
  clearAuthCookies(res);
  return res;
});
