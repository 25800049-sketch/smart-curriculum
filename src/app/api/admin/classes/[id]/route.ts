import { withAuth } from '@/server/auth/guard';
import { deleteClass, getClassDetail } from '@/server/admin/service';
import { getRequestMeta } from '@/server/http/request';
import { ok } from '@/server/http/response';

/** GET /api/admin/classes/:id — the class plus its full subject list, for the View dialog. */
export const GET = withAuth<{ params: Promise<{ id: string }> }>(
  async (_req, ctx) => {
    const { id } = await ctx.params;
    return ok(await getClassDetail(id), 'Class retrieved');
  },
  { anyPermission: ['class.read', 'class.manage'] },
);

/**
 * DELETE /api/admin/classes/:id
 *
 * The one hard delete among the admin routes — see `deleteClass` for why it's
 * safe: it's guarded to only ever succeed on a class with no students and no
 * subjects, so there's nothing left to orphan.
 */
export const DELETE = withAuth<{ params: Promise<{ id: string }> }>(
  async (req, ctx, auth) => {
    const { id } = await ctx.params;
    await deleteClass(id, auth.id, getRequestMeta(req));
    return ok(null, 'Class deleted');
  },
  { permissions: ['class.manage'] },
);
