import { withAuth } from '@/server/auth/guard';
import { getMe } from '@/server/auth/service';
import { ok } from '@/server/http/response';

/**
 * GET /api/auth/my-profile — the current principal.
 *
 * Read fresh from Mongo rather than echoed back from the JWT, so a role change
 * or class transfer takes effect on the next page load instead of waiting out
 * the token's lifetime.
 */
export const GET = withAuth(async (_req, _ctx, auth) => {
  const profile = await getMe(auth.id);
  return ok(profile, 'Profile retrieved');
});
