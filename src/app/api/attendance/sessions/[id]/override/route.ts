import { z } from 'zod';
import { withAuth } from '@/server/auth/guard';
import { overrideAttendance } from '@/server/attendance/service';
import { parseBody } from '@/server/http/request';
import { ok } from '@/server/http/response';

const OverrideSchema = z.object({
  studentId: z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid student id'),
  status: z.enum(['present', 'late', 'absent', 'excused']),
});

/**
 * POST /api/attendance/sessions/:id/override — set a status by hand.
 *
 * Reality needs an escape hatch: a flat battery, a broken camera, an approved
 * absence. The override records `markedBy`, so a changed mark is always
 * attributable to the teacher who made the call.
 */
export const POST = withAuth<{ params: Promise<{ id: string }> }>(
  async (req, ctx, auth) => {
    const { id } = await ctx.params;
    const { studentId, status } = await parseBody(req, OverrideSchema);

    const result = await overrideAttendance(id, studentId, status, auth.id);
    return ok(result, `Marked ${status}`);
  },
  { permissions: ['attendance.record.override'] },
);
