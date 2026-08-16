import { withAuth } from '@/server/auth/guard';
import { deleteSubject } from '@/server/admin/service';
import { getRequestMeta } from '@/server/http/request';
import { ok } from '@/server/http/response';

/**
 * DELETE /api/admin/subjects/:id
 *
 * Guarded the same way `DELETE /api/admin/classes/:id` is: only succeeds when
 * nothing — no timetable slot, no attendance session — points at this subject.
 */
export const DELETE = withAuth<{ params: Promise<{ id: string }> }>(
  async (req, ctx, auth) => {
    const { id } = await ctx.params;
    await deleteSubject(id, auth.id, getRequestMeta(req));
    return ok(null, 'Subject removed');
  },
  { permissions: ['subject.manage'] },
);
