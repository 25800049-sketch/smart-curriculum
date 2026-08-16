import { Types } from 'mongoose';
import { connectDB } from '@/server/db/mongoose';
import {
  Subject,
  TimetableSlot,
  User,
  type ISubject,
  type IUser,
} from '@/server/db/models';
import {
  PERIOD_GRID,
  formatTime,
  toMinutes,
  type PeriodDefinition,
} from '@/config/periods';

/**
 * Free-period detection.
 *
 * The core idea is that free periods are **derived, never stored**. The
 * timetable holds only scheduled classes, so a gap is simply a cell in the
 * institution's period grid with no row against it. That means the timetable and
 * the planner can never disagree: delete a class and its period becomes free in
 * the same breath, with no second table to keep in sync.
 */

export interface ScheduledPeriod {
  kind: 'class';
  periodIndex: number;
  label: string;
  start: string;
  end: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  teacherName: string;
  room: string | null;
}

export interface FreePeriod {
  kind: 'free';
  periodIndex: number;
  label: string;
  start: string;
  end: string;
}

export type DayCell = ScheduledPeriod | FreePeriod;

/**
 * A run of consecutive free periods, treated as one block.
 *
 * Merging matters: two adjacent 50-minute gaps are not two 50-minute
 * opportunities, they are one 100-minute one — and that changes what is worth
 * suggesting. A student can start a real project in 100 minutes; in 50 they
 * can only revise.
 */
export interface FreeGap {
  startPeriod: number;
  endPeriod: number;
  start: string;
  end: string;
  startLabel: string;
  endLabel: string;
  /** Wall-clock length of the whole run, including any break between periods. */
  durationMinutes: number;
  periodCount: number;
}

/** Build the full day for a class: every grid cell, class or free. */
export async function getDaySchedule(
  classId: string,
  dayOfWeek: number,
): Promise<DayCell[]> {
  await connectDB();

  const slots = await TimetableSlot.find({
    classId: new Types.ObjectId(classId),
    dayOfWeek,
  }).lean();

  const [subjects, teachers] = await Promise.all([
    Subject.find({ _id: { $in: slots.map((s) => s.subjectId) } }).lean<ISubject[]>(),
    User.find({ _id: { $in: slots.map((s) => s.teacherId) } })
      .select('firstName lastName')
      .lean<IUser[]>(),
  ]);

  const subjectById = new Map(subjects.map((s) => [s._id.toString(), s]));
  const teacherById = new Map(teachers.map((t) => [t._id.toString(), t]));
  const slotByPeriod = new Map(slots.map((s) => [s.periodIndex, s]));

  return PERIOD_GRID.map((period): DayCell => {
    const slot = slotByPeriod.get(period.index);

    if (!slot) {
      return {
        kind: 'free',
        periodIndex: period.index,
        label: period.label,
        start: period.start,
        end: period.end,
      };
    }

    const subject = subjectById.get(slot.subjectId.toString());
    const teacher = teacherById.get(slot.teacherId.toString());

    return {
      kind: 'class',
      periodIndex: period.index,
      label: period.label,
      start: period.start,
      end: period.end,
      subjectId: slot.subjectId.toString(),
      subjectCode: subject?.code ?? '',
      subjectName: subject?.name ?? '',
      teacherName: teacher
        ? `${teacher.firstName} ${teacher.lastName}`.trim()
        : '',
      room: slot.room ?? null,
    };
  });
}

/** Collapse consecutive free cells into gaps. */
export function detectGaps(day: readonly DayCell[]): FreeGap[] {
  const gaps: FreeGap[] = [];
  let run: FreePeriod[] = [];

  const flush = () => {
    if (run.length === 0) return;

    const first = run[0];
    const last = run[run.length - 1];

    gaps.push({
      startPeriod: first.periodIndex,
      endPeriod: last.periodIndex,
      start: first.start,
      end: last.end,
      startLabel: formatTime(first.start),
      endLabel: formatTime(last.end),
      // Wall-clock, not the sum of period lengths: the break between period 1
      // and period 2 is free time too, and a student planning their morning
      // cares about the real span.
      durationMinutes: toMinutes(last.end) - toMinutes(first.start),
      periodCount: run.length,
    });
    run = [];
  };

  for (const cell of day) {
    if (cell.kind === 'free') run.push(cell);
    else flush();
  }
  flush();

  return gaps;
}

/**
 * Trailing free periods at the end of the day are dropped.
 *
 * If the last two cells are free, the student has simply gone home — presenting
 * that as a study opportunity would be advice nobody follows, and a planner that
 * suggests things nobody does stops being read at all.
 */
export function dropTrailingGap(day: readonly DayCell[], gaps: FreeGap[]): FreeGap[] {
  const lastClassIndex = day.reduce(
    (acc, cell, i) => (cell.kind === 'class' ? i : acc),
    -1,
  );
  if (lastClassIndex === -1) return [];
  return gaps.filter((g) => g.startPeriod < lastClassIndex);
}

/** Whether a gap is happening right now, for the "you're free now" callout. */
export function isGapActive(gap: FreeGap, now: Date = new Date()): boolean {
  const minutes = now.getHours() * 60 + now.getMinutes();
  return minutes >= toMinutes(gap.start) && minutes < toMinutes(gap.end);
}

export function findCurrentPeriod(
  day: readonly DayCell[],
  now: Date = new Date(),
): DayCell | null {
  const minutes = now.getHours() * 60 + now.getMinutes();
  return (
    day.find(
      (cell) => minutes >= toMinutes(cell.start) && minutes < toMinutes(cell.end),
    ) ?? null
  );
}

export function periodDefinitions(): readonly PeriodDefinition[] {
  return PERIOD_GRID;
}
