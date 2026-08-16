import { NextResponse } from 'next/server';
import { withPublic } from '@/server/auth/guard';
import { setCsrfCookie, newCsrfToken } from '@/server/auth/cookies';
import { refreshTokenExpirySeconds } from '@/server/auth/tokens';

/**
 * GET /api/auth/csrf — issue a CSRF token before there is a session.
 *
 * The double-submit scheme needs the cookie to already exist when the first
 * cookie-authenticated mutation is sent. Login itself does not need one (it
 * carries credentials rather than an ambient cookie), but a client that
 * attempts a silent refresh on boot does.
 */
export const GET = withPublic(async () => {
  const csrfToken = newCsrfToken();

  const res = NextResponse.json({
    success: true as const,
    message: 'CSRF token issued',
    data: { csrfToken },
  });

  setCsrfCookie(res, refreshTokenExpirySeconds(), csrfToken);
  return res;
});
