import { withAuth } from '@/server/auth/guard';
import { ok } from '@/server/http/response';

/**
 * GET /api/auth/my-permissions — the caller's effective permission codes.
 *
 * This single list drives *both* sides of authorization: `withAuth` compares it
 * against a route's requirements, and the sidebar filters its links against the
 * same codes with the same matcher (`lib/permissions.ts`). One source, so the
 * menu can never advertise something the API would refuse.
 */
export const GET = withAuth(async (_req, _ctx, auth) => {
  return ok(
    { permissions: auth.permissions, roleCode: auth.roleCode },
    'Permissions retrieved',
  );
});
