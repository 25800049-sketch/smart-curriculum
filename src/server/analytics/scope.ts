import { Types } from 'mongoose';
import { connectDB } from '@/server/db/mongoose';
import { Subject } from '@/server/db/models';
import { hasPermission } from '@/lib/permissions';
import { HttpError } from '@/server/http/response';
import type { AuthContext } from '@/server/auth/guard';

/**
 * Resolve *which* data a caller may see, given what they may do.
 *
 * Permissions answer "can you open analytics"; this answers "whose analytics".
 * Keeping the two separate is what stops a teacher with `analytics.class` from
 * reading another department's numbers by changing a query parameter — the
 * permission is necessary but never sufficient on its own.
 */

export type AnalyticsScope =
  | { level: 'self'; studentId: string }
  | { level: 'class'; classIds: string[] }
  | { level: 'institution' };

/** The classes a teacher actually teaches, derived from their subjects. */
export async function getTeacherClassIds(teacherId: string): Promise<string[]> {
  await connectDB();

  const subjects = await Subject.find({
    teacherId: new Types.ObjectId(teacherId),
    isActive: true,
  })
    .select('classId')
    .lean();

  return [...new Set(subjects.map((s) => s.classId.toString()))];
}

/**
 * Widest scope this caller is entitled to.
 *
 * Checked most-privileged first so an admin (who holds `*`) resolves to
 * institution level without also matching the narrower branches.
 */
export async function resolveScope(auth: AuthContext): Promise<AnalyticsScope> {
  if (hasPermission(auth.permissions, 'analytics.institution')) {
    return { level: 'institution' };
  }

  if (hasPermission(auth.permissions, 'analytics.class')) {
    return { level: 'class', classIds: await getTeacherClassIds(auth.id) };
  }

  if (hasPermission(auth.permissions, 'analytics.self')) {
    return { level: 'self', studentId: auth.id };
  }

  throw new HttpError('You do not have access to analytics', 403, 'FORBIDDEN');
}

/**
 * Authorize a specific class id against the caller's scope.
 *
 * Used wherever a class id arrives from the client — a filter dropdown, a
 * bookmarked URL — so the id is always checked against what the caller owns
 * rather than trusted because it was well-formed.
 */
export async function assertClassAccess(
  auth: AuthContext,
  classId: string,
): Promise<void> {
  const scope = await resolveScope(auth);

  if (scope.level === 'institution') return;

  if (scope.level === 'class' && scope.classIds.includes(classId)) return;

  throw new HttpError('You do not teach that class', 403, 'FORBIDDEN');
}
