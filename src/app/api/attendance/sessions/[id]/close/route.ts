import { withAuth } from '@/server/auth/guard';
import { closeSession } from '@/server/attendance/service';
import { ok } from '@/server/http/response';

/**
 * POST /api/attendance/sessions/:id/close
 *
 * Finalizes the register: everyone still unmarked is written as `absent`. That
 * explicit write is what lets every downstream query be a simple count instead
 * of a reconstruction of who was expected.
 */
export const POST = withAuth<{ params: Promise<{ id: string }> }>(
  async (_req, ctx, auth) => {
    const { id } = await ctx.params;
    const result = await closeSession(id, auth.id);

    return ok(
      result,
      `Session closed. ${result.absentMarked} student${result.absentMarked === 1 ? '' : 's'} marked absent.`,
    );
  },
  { permissions: ['attendance.session.close'] },
);
