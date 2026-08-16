/**
 * The institution's fixed daily period grid.
 *
 * This is the *frame*; `sca_timetable_slots` fills individual cells. Any cell a
 * class has no slot for is, by definition, a free period — which is how
 * `lib/planner/free-periods.ts` detects them without ever storing "free" rows.
 */
export interface PeriodDefinition {
  index: number;
  label: string;
  /** "HH:mm", 24-hour, institution-local. */
  start: string;
  end: string;
}

export const PERIOD_GRID: readonly PeriodDefinition[] = [
  { index: 0, label: 'Period 1', start: '09:00', end: '09:50' },
  { index: 1, label: 'Period 2', start: '09:50', end: '10:40' },
  { index: 2, label: 'Period 3', start: '10:55', end: '11:45' },
  { index: 3, label: 'Period 4', start: '11:45', end: '12:35' },
  { index: 4, label: 'Period 5', start: '13:20', end: '14:10' },
  { index: 5, label: 'Period 6', start: '14:10', end: '15:00' },
  { index: 6, label: 'Period 7', start: '15:10', end: '16:00' },
  { index: 7, label: 'Period 8', start: '16:00', end: '16:50' },
] as const;

/**
 * The days the timetable editor and every week view render — the full week,
 * Monday first. Values match JS `Date#getDay()` (0 = Sunday … 6 = Saturday),
 * just reordered so the grid reads the way a school week is actually written
 * down, with Saturday and Sunday as the last two columns rather than missing
 * entirely. An institution that runs no weekend classes simply leaves those
 * columns free — same as any other day with nothing scheduled.
 */
export const WORKING_DAYS = [1, 2, 3, 4, 5, 6, 0] as const;

export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function getPeriod(index: number): PeriodDefinition | undefined {
  return PERIOD_GRID.find((p) => p.index === index);
}

/** Minutes since midnight for an "HH:mm" string. */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function periodDurationMinutes(p: PeriodDefinition): number {
  return toMinutes(p.end) - toMinutes(p.start);
}

/** Human-friendly "9:00 AM" rendering for the UI. */
export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function isWorkingDay(dayOfWeek: number): boolean {
  return (WORKING_DAYS as readonly number[]).includes(dayOfWeek);
}
