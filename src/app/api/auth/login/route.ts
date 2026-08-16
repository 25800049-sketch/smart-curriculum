import { z } from 'zod';
import { NextResponse } from 'next/server';
import { withPublic } from '@/server/auth/guard';
import { login } from '@/server/auth/service';
import { setAuthCookies, newCsrfToken } from '@/server/auth/cookies';
import { getRequestMeta, parseBody } from '@/server/http/request';
import { enforceRateLimit } from '@/server/http/rate-limit';

const LoginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

/**
 * POST /api/auth/login — the single sign-in endpoint for every role.
 *
 * There is no role selector: the account's role is looked up in `sca_roles` and
 * everything downstream (permissions, sidebar, landing page) follows from it.
 *
 * The response serves two clients at once:
 *  - **Browsers** get HttpOnly cookies, so server components can authenticate a
 *    plain document request before any JS has run.
 *  - **API clients** get `accessToken` in the body for `Authorization: Bearer`.
 *
 * `csrfToken` is echoed so the client can issue its first mutation without
 * having to parse it back out of `document.cookie`.
 */
export const POST = withPublic(async (req) => {
  const meta = getRequestMeta(req);

  enforceRateLimit(`login:${meta.ipAddress ?? 'unknown'}`, {
    limit: 5,
    windowMs: 60_000,
  });

  const { email, password } = await parseBody(req, LoginSchema);
  const result = await login(email, password, meta);

  // Minted up front: NextResponse.json() serializes the body immediately, so
  // the token must exist before we build it.
  const csrfToken = newCsrfToken();

  const res = NextResponse.json({
    success: true as const,
    message: 'Signed in successfully',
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
