import { z } from 'zod';
import { withAuth } from '@/server/auth/guard';
import { buildDayPlan } from '@/server/planner/suggest';
import { parseQuery } from '@/server/http/request';
import { ok } from '@/server/http/response';

const QuerySchema = z.object({
  /** ISO date; defaults to today. Lets the student look ahead to tomorrow. */
  date: z.string().optional(),
});

/**
 * GET /api/planner/me — today's schedule, its free periods, and what to do.
 *
 * The plan is computed on request rather than stored. Suggestions depend on
 * live inputs — which tasks are still open, current per-subject attendance, and
 * the time of day — so a cached plan would be wrong within the hour, and the
 * computation is two indexed queries plus arithmetic.
 */
export const GET = withAuth(
  async (req, _ctx, auth) => {
    const { date } = parseQuery(req, QuerySchema);

    const target = date ? new Date(date) : new Date();
    if (Number.isNaN(target.getTime())) {
      return ok(await buildDayPlan(auth.id), 'Plan retrieved');
    }

    return ok(await buildDayPlan(auth.id, target), 'Plan retrieved');
  },
  { permissions: ['planner.read'] },
);
