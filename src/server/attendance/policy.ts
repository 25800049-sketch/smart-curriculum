import type { AttendanceStatus } from '@/lib/types';

/**
 * Attendance policy — the institutional rules, isolated from the mechanics.
 *
 * These are the judgement calls an institution should be able to change without
 * anyone touching the QR verification or the database layer, so they live in one
 * small, obvious file.
 */

/** Default grace, in minutes, before a scan counts as late. */
export const DEFAULT_LATE_AFTER_MINUTES = 10;

/**
 * Decide the status for a scan.
 *
 * The chosen rule: **late still counts as attended.** A student who walked in
 * eleven minutes down is present for most of the lesson, and a policy that
 * marked them absent would push them to skip the period entirely — the metric
 * would end up discouraging the behaviour it exists to encourage. The
 * distinction is preserved in the record so a teacher can see chronic lateness,
 * but it does not cost attendance percentage.
 */
export function statusForScan(
  scannedAt: Date,
  sessionOpenedAt: Date,
  lateAfterMinutes: number = DEFAULT_LATE_AFTER_MINUTES,
): Extract<AttendanceStatus, 'present' | 'late'> {
  const minutesLate =
    (scannedAt.getTime() - sessionOpenedAt.getTime()) / 60_000;
  return minutesLate > lateAfterMinutes ? 'late' : 'present';
}

/** Statuses that count toward the attendance percentage numerator. */
export const ATTENDED_STATUSES: readonly AttendanceStatus[] = [
  'present',
  'late',
] as const;

/**
 * Statuses excluded from the denominator entirely.
 *
 * An excused absence (medical leave, a sanctioned event) should neither help
 * nor hurt: counting it as attended would overstate engagement, counting it as
 * absent would penalise a student for something the institution approved.
 * Removing it from both sides is the only neutral option.
 */
export const EXCLUDED_STATUSES: readonly AttendanceStatus[] = ['excused'] as const;

export function isAttended(status: AttendanceStatus): boolean {
  return ATTENDED_STATUSES.includes(status);
}

export function countsTowardTotal(status: AttendanceStatus): boolean {
  return !EXCLUDED_STATUSES.includes(status);
}

/** Attendance percentage from a set of records, honouring the rules above. */
export function attendancePercent(
  statuses: readonly AttendanceStatus[],
): number {
  const counted = statuses.filter(countsTowardTotal);
  if (counted.length === 0) return 0;
  const attended = counted.filter(isAttended).length;
  return (attended / counted.length) * 100;
}
