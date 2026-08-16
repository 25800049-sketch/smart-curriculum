import { z } from 'zod';
import { withAuth } from '@/server/auth/guard';
import { markAttendance } from '@/server/attendance/service';
import { getRequestMeta, parseBody } from '@/server/http/request';
import { ok } from '@/server/http/response';

const MarkSchema = z.object({
  token: z.string().min(1, 'Scan token is required'),
});

/**
 * POST /api/attendance/mark — a student marks themselves present from a scan.
 *
 * `attendance.mark` is a student-only permission. Teachers deliberately do not
 * hold it, and their grant list enumerates `attendance.session.*` rather than
 * using `attendance.*`, precisely so this route stays out of reach — a teacher
 * marking their own attendance would be meaningless, and the wildcard would
 * have granted it silently.
 *
 * Re-scanning a valid code returns 200 with `alreadyMarked: true`. From the
 * student's point of view being already marked is success, not an error.
 */
export const POST = withAuth(
  async (req, _ctx, auth) => {
    const { token } = await parseBody(req, MarkSchema);
    const { ipAddress } = getRequestMeta(req);

    const result = await markAttendance(token, auth.id, ipAddress);

    return ok(
      result,
      result.alreadyMarked
        ? 'You were already marked for this period'
        : result.status === 'late'
          ? 'Marked late'
          : 'Marked present',
    );
  },
  { permissions: ['attendance.mark'] },
);
