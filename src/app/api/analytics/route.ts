import { z } from 'zod';
import { withAuth } from '@/server/auth/guard';
import {
  getClassSummaries,
  getDailyTrend,
  getInstitutionSummary,
  getStudentBySubject,
  getStudentRows,
  getStudentSummary,
} from '@/server/analytics/attendance';
import { assertClassAccess, resolveScope } from '@/server/analytics/scope';
import { parseQuery } from '@/server/http/request';
import { ok } from '@/server/http/response';

const QuerySchema = z.object({
  classId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  days: z.coerce.number().int().min(7).max(180).default(30),
});

/**
 * GET /api/analytics — one endpoint, three answers.
 *
 * Rather than three routes a client must choose between (and could choose
 * wrongly), the caller's own scope decides what comes back. A student cannot
 * request the institution view because there is no parameter that asks for it;
 * `resolveScope` reads their permissions, not their query string.
 *
 * `classId` narrows *within* an already-authorized scope, and is checked by
 * `assertClassAccess` — a teacher passing another department's id gets 403.
 */
export const GET = withAuth(
  async (req, _ctx, auth) => {
    const { classId, days } = parseQuery(req, QuerySchema);
    const scope = await resolveScope(auth);

    if (classId) await assertClassAccess(auth, classId);

    if (scope.level === 'self') {
      const [summary, bySubject, trend] = await Promise.all([
        getStudentSummary(scope.studentId),
        getStudentBySubject(scope.studentId),
        getDailyTrend({ studentId: scope.studentId }, days),
      ]);
      return ok({ level: 'self', summary, bySubject, trend }, 'Analytics retrieved');
    }

    if (scope.level === 'class') {
      const scoped = classId ? [classId] : scope.classIds;
      const [classes, students, trend] = await Promise.all([
        getClassSummaries(scoped),
        getStudentRows({ classIds: scoped }),
        getDailyTrend(classId ? { classId } : {}, days),
      ]);
      return ok(
        { level: 'class', classes, students, trend, classIds: scope.classIds },
        'Analytics retrieved',
      );
    }

    const [institution, classes, students, trend] = await Promise.all([
      getInstitutionSummary(),
      getClassSummaries(),
      getStudentRows(classId ? { classId } : {}),
      getDailyTrend(classId ? { classId } : {}, days),
    ]);

    return ok(
      { level: 'institution', institution, classes, students, trend },
      'Analytics retrieved',
    );
  },
  { anyPermission: ['analytics.self', 'analytics.class', 'analytics.institution'] },
);
