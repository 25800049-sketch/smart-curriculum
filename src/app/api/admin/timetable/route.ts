import { z } from 'zod';
import { withAuth } from '@/server/auth/guard';
import { clearSlot, upsertSlot } from '@/server/admin/service';
import { buildWeekForClass } from '@/server/planner/timetable';
import { getRequestMeta, parseBody, parseQuery } from '@/server/http/request';
import { ok } from '@/server/http/response';

const QuerySchema = z.object({
  classId: z.string().regex(/^[a-f0-9]{24}$/i, 'Pick a class'),
});

const SlotSchema = z.object({
  classId: z.string().regex(/^[a-f0-9]{24}$/i),
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  periodIndex: z.coerce.number().int().min(0).max(15),
  /** null clears the cell — which is exactly how a free period is created. */
  subjectId: z.string().regex(/^[a-f0-9]{24}$/i).nullable(),
  room: z.string().trim().max(40).nullable().optional(),
});

export const GET = withAuth(
  async (req) => {
    const { classId } = parseQuery(req, QuerySchema);
    return ok(await buildWeekForClass(classId, ''), 'Timetable retrieved');
  },
  { permissions: ['timetable.manage'] },
);

/**
 * PUT — set or clear one cell of the grid.
 *
 * Idempotent by design: the admin UI sends the desired state of a cell rather
 * than a create/update/delete verb, so repeatedly saving the same value is a
 * no-op and there is no way to end up with two rows for one slot.
 */
export const PUT = withAuth(
  async (req, _ctx, auth) => {
    const input = await parseBody(req, SlotSchema);
    const meta = getRequestMeta(req);

    if (input.subjectId === null) {
      await clearSlot(input.classId, input.dayOfWeek, input.periodIndex, auth.id, meta);
      return ok(null, 'Period cleared — it is now free');
    }

    await upsertSlot({ ...input, subjectId: input.subjectId }, auth.id, meta);
    return ok(null, 'Timetable updated');
  },
  { permissions: ['timetable.manage'] },
);
