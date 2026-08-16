import { withAuth } from '@/server/auth/guard';
import { getRoster, getSessionForTeacher } from '@/server/attendance/service';
import { ok } from '@/server/http/response';

/** GET /api/attendance/sessions/:id — session header plus the full roster. */
export const GET = withAuth<{ params: Promise<{ id: string }> }>(
  async (_req, ctx, auth) => {
    const { id } = await ctx.params;

    const [session, roster] = await Promise.all([
      getSessionForTeacher(id, auth.id),
      getRoster(id),
    ]);

    return ok({ session, roster }, 'Session retrieved');
  },
  { permissions: ['attendance.session.read'] },
);
