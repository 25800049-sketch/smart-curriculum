import { z } from 'zod';
import { withAuth } from '@/server/auth/guard';
import { createTest, listTestsForClass, listTestsForTeacher } from '@/server/tests/service';
import { getRequestMeta, parseBody } from '@/server/http/request';
import { created, ok } from '@/server/http/response';

const CreateTestSchema = z.object({
  subjectId: z.string().regex(/^[a-f0-9]{24}$/i, 'Pick a subject'),
  title: z.string().trim().min(2, 'Give the test a title').max(120),
  description: z.string().trim().max(500).nullable().optional(),
  testDate: z.string().min(1, 'Pick a date and time'),
  durationMinutes: z.coerce.number().int().min(1).max(600).nullable().optional(),
  maxMarks: z.coerce.number().int().min(1).max(1000).nullable().optional(),
});

/**
 * GET returns a different list depending on who's asking: a teacher sees
 * tests they've announced, a student sees tests for their own class. Both
 * hold `test.manage`/`test.read` respectively (or `*`, for an admin), so the
 * branch happens inside the handler rather than as two separate routes.
 */
export const GET = withAuth(
  async (_req, _ctx, auth) => {
    if (auth.roleCode === 'STUDENT') {
      if (!auth.classId) return ok([], 'No tests');
      return ok(await listTestsForClass(auth.classId), 'Tests retrieved');
    }
    return ok(await listTestsForTeacher(auth.id), 'Tests retrieved');
  },
  { anyPermission: ['test.manage', 'test.read'] },
);

export const POST = withAuth(
  async (req, _ctx, auth) => {
    const input = await parseBody(req, CreateTestSchema);
    const result = await createTest(input, auth.id, getRequestMeta(req));
    return created(
      result,
      `${input.title} announced — ${result.emailsSent}/${result.studentCount} students emailed`,
    );
  },
  { permissions: ['test.manage'] },
);
