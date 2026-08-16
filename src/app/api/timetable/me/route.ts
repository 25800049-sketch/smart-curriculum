import { withAuth } from '@/server/auth/guard';
import { getStudentWeek, getTeacherWeek } from '@/server/planner/timetable';
import { ok } from '@/server/http/response';

/**
 * GET /api/timetable/me — the caller's own week.
 *
 * The role decides which week that means: a student sees their class's grid, a
 * teacher sees the periods they teach. Same route, same permission — the answer
 * is derived from who is asking rather than from a parameter they could change.
 */
export const GET = withAuth(
  async (_req, _ctx, auth) => {
    const week =
      auth.roleCode === 'STUDENT'
        ? await getStudentWeek(auth.id)
        : await getTeacherWeek(auth.id);

    return ok(week, 'Timetable retrieved');
  },
  { permissions: ['timetable.read'] },
);
