import { z } from 'zod';
import { withAuth } from '@/server/auth/guard';
import {
  getTeacherSessions,
  getTeacherToday,
  openSession,
} from '@/server/attendance/service';
import { parseBody } from '@/server/http/request';
import { created, ok } from '@/server/http/response';

const OpenSessionSchema = z.object({
  classId: z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid class id'),
  subjectId: z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid subject id'),
  periodIndex: z.coerce.number().int().min(0).max(15),
  lateAfterMinutes: z.coerce.number().int().min(0).max(60).optional(),
});

/** GET /api/attendance/sessions — today's teaching load plus recent sessions. */
export const GET = withAuth(
  async (_req, _ctx, auth) => {
    const [today, recent] = await Promise.all([
      getTeacherToday(auth.id),
      getTeacherSessions(auth.id),
    ]);
    return ok({ today, recent }, 'Sessions retrieved');
  },
  { permissions: ['attendance.session.read'] },
);

/**
 * POST /api/attendance/sessions — open a session for a period.
 *
 * Idempotent per class-period-day: calling it twice returns the same session,
 * so a double-click or a page reload cannot split one class's roster in two.
 */
export const POST = withAuth(
  async (req, _ctx, auth) => {
    const input = await parseBody(req, OpenSessionSchema);
    const session = await openSession({ ...input, teacherId: auth.id });

    return created(
      { id: session._id.toString(), status: session.status },
      'Attendance session is live',
    );
  },
  { permissions: ['attendance.session.create'] },
);
