import { z } from 'zod';
import { withAuth } from '@/server/auth/guard';
import { getStudentRows } from '@/server/analytics/attendance';
import { assertClassAccess, resolveScope } from '@/server/analytics/scope';
import { parseQuery } from '@/server/http/request';
import { forbidden } from '@/server/http/response';

const QuerySchema = z.object({
  classId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
});

/**
 * Escape a value for CSV.
 *
 * The leading-character guard is the important part: Excel and Sheets treat a
 * cell starting with `=`, `+`, `-` or `@` as a formula, so a student named
 * `=cmd|...` would execute on open. Prefixing a single quote neutralises that
 * without changing what a human reads.
 */
function csvCell(value: unknown): string {
  const raw = value == null ? '' : String(value);
  const guarded = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

/**
 * GET /api/analytics/export?classId=… — attendance report as CSV.
 *
 * Scoped exactly like the analytics endpoint, so export can never widen what a
 * caller can already see on screen.
 */
export const GET = withAuth(
  async (req, _ctx, auth) => {
    const { classId } = parseQuery(req, QuerySchema);
    const scope = await resolveScope(auth);

    if (scope.level === 'self') {
      return forbidden('Export is available to teachers and administrators');
    }
    if (classId) await assertClassAccess(auth, classId);

    const rows = await getStudentRows(
      classId
        ? { classId }
        : scope.level === 'class'
          ? { classIds: scope.classIds }
          : {},
    );

    const header = [
      'Roll number',
      'Student',
      'Class',
      'Attended',
      'Total',
      'Attendance %',
      'At risk',
    ];

    const body = rows.map((r) => [
      r.rollNumber,
      r.name,
      r.classCode,
      r.attended,
      r.total,
      r.percent.toFixed(1),
      r.atRisk ? 'YES' : '',
    ]);

    const csv = [header, ...body]
      .map((row) => row.map(csvCell).join(','))
      .join('\r\n');

    const stamp = new Date().toISOString().slice(0, 10);

    return new Response(`﻿${csv}`, {
      headers: {
        // The BOM makes Excel read this as UTF-8 rather than mangling names.
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="attendance-${stamp}.csv"`,
      },
    });
  },
  { permissions: ['attendance.report.read'] },
);
