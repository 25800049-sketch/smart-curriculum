import { withAuth } from '@/server/auth/guard';
import {
  getDailyTrend,
  getStudentBySubject,
  getStudentRecords,
  getStudentSummary,
} from '@/server/analytics/attendance';
import { ok } from '@/server/http/response';

/**
 * GET /api/attendance/me — the signed-in student's own attendance.
 *
 * Scoped to `auth.id` with no id parameter anywhere in the route, so there is
 * no shape of request that could return someone else's record. That is stronger
 * than checking an id against the caller: the unsafe call cannot be expressed.
 */
export const GET = withAuth(
  async (_req, _ctx, auth) => {
    const [summary, bySubject, trend, records] = await Promise.all([
      getStudentSummary(auth.id),
      getStudentBySubject(auth.id),
      getDailyTrend({ studentId: auth.id }, 30),
      getStudentRecords(auth.id, 60),
    ]);

    return ok({ summary, bySubject, trend, records }, 'Attendance retrieved');
  },
  { permissions: ['attendance.self.read'] },
);
