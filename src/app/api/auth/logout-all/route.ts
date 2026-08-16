import { NextResponse } from 'next/server';
import { withAuth } from '@/server/auth/guard';
import { logoutAll } from '@/server/auth/service';
import { clearAuthCookies } from '@/server/auth/cookies';
import { getRequestMeta } from '@/server/http/request';

/** POST /api/auth/logout-all — revoke every session for this user, on every device. */
export const POST = withAuth(async (req, _ctx, auth) => {
  const count = await logoutAll(auth.id, getRequestMeta(req));

  const res = NextResponse.json({
    success: true as const,
    message: `Signed out of ${count} session${count === 1 ? '' : 's'}`,
    data: { count },
  });
  clearAuthCookies(res);
  return res;
});
