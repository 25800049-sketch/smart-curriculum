import { Types } from 'mongoose';
import { connectDB } from '@/server/db/mongoose';
import { Task, User, type ITask, type IUser } from '@/server/db/models';
import { getStudentBySubject } from '@/server/analytics/attendance';
import {
  detectGaps,
  dropTrailingGap,
  getDaySchedule,
  isGapActive,
  type DayCell,
  type FreeGap,
} from './free-periods';
import { formatTime } from '@/config/periods';
import type { TaskKind, TaskPriority } from '@/lib/types';

/**
 * The free-period planner.
 *
 * A rule-based ranker, not a model. Every suggestion can be traced to a stated
 * reason, which matters more here than sophistication: a student who is told
 * "because CS303 is your weakest subject at 61%" will act on it, whereas an
 * unexplained recommendation gets ignored.
 */

export interface ScoredSuggestion {
  taskId: string;
  title: string;
  kind: TaskKind;
  subjectCode: string | null;
  estimatedMinutes: number;
  priority: TaskPriority;
  dueDate: string | null;
  score: number;
  /** Human-readable justification, shown in the UI beneath the title. */
  reason: string;
  /** True when the task is longer than the gap — suggested as a partial session. */
  partial: boolean;
}

export interface PlannedGap extends FreeGap {
  active: boolean;
  suggestions: ScoredSuggestion[];
}

export interface DayPlan {
  date: string;
  dayOfWeek: number;
  isTeachingDay: boolean;
  schedule: DayCell[];
  gaps: PlannedGap[];
  totalFreeMinutes: number;
  /**
   * True when the plan is for a later day than the one asked for — set when the
   * requested day has no classes and we looked ahead. The UI says so rather than
   * silently presenting a different day's schedule as today's.
   */
  isLookahead: boolean;
}

export interface ScoringContext {
  /** Attendance percentage per subject id — lower means more in need of time. */
  attendanceBySubject: Map<string, number>;
  now: Date;
}

/* ===================== THE SCORING RULES ===================== */

/**
 * Weights, gathered here so the policy is legible and adjustable in one place
 * rather than buried in the arithmetic below.
 *
 * The relative sizes encode a stance: **deadlines dominate**. A student with an
 * assignment due tomorrow should be told to do that assignment, even if another
 * subject has worse attendance — the deadline is the thing with a real
 * consequence attached, and it passes.
 */
export const WEIGHTS = {
  /** Applied to overdue and imminent work. The largest term, by design. */
  urgency: 45,
  /** Rewards spending time on subjects the student is falling behind in. */
  weakSubject: 25,
  /** Rewards tasks that actually finish inside the gap. */
  fit: 20,
  /** The student's own stated priority. */
  priority: 10,
} as const;

/**
 * Urgency from the due date, on a 0–1 curve.
 *
 * Overdue work scores above 1 so it always outranks anything merely upcoming;
 * beyond a week out, the term goes to nearly nothing, because a task due in ten
 * days is not what this free period is for.
 */
function urgencyFactor(dueDate: Date | null, now: Date): number {
  if (!dueDate) return 0.15; // undated work still deserves a little pull

  const days = (dueDate.getTime() - now.getTime()) / 86_400_000;

  if (days < 0) return 1.2; // overdue — outranks everything
  if (days < 1) return 1.0; // due today
  if (days < 2) return 0.8; // due tomorrow
  if (days < 4) return 0.5;
  if (days < 8) return 0.25;
  return 0.1;
}

/**
 * How much this subject needs attention, on a 0–1 scale.
 *
 * Anchored to the 75% pass mark: a subject at or above 85% contributes nothing,
 * and the term climbs as attendance falls below the threshold.
 */
function weakSubjectFactor(percent: number | undefined): number {
  if (percent === undefined) return 0;
  if (percent >= 85) return 0;
  if (percent >= 75) return 0.3;
  if (percent >= 65) return 0.7;
  return 1;
}

/**
 * How well the task fits the time available, on a 0–1 scale.
 *
 * The peak is at "comfortably fits with a little room". A task that exactly
 * fills the gap scores slightly lower than one that leaves five minutes, because
 * a student who has to pack up mid-sentence does not come back to it. Tasks
 * longer than the gap are not excluded — they are proposed as a partial session,
 * at a discount.
 */
function fitFactor(estimatedMinutes: number, gapMinutes: number): number {
  if (gapMinutes <= 0) return 0;
  const ratio = estimatedMinutes / gapMinutes;

  if (ratio <= 0.5) return 0.75; // finishes easily, but under-uses the gap
  if (ratio <= 0.9) return 1; // the sweet spot
  if (ratio <= 1) return 0.9;
  if (ratio <= 2) return 0.45; // a worthwhile chunk of a bigger task
  return 0.2; // too big to make real progress on
}

const PRIORITY_FACTOR: Record<TaskPriority, number> = {
  high: 1,
  medium: 0.55,
  low: 0.2,
};

/**
 * Score one task against one gap.
 *
 * Kept as a small pure function so the policy can be reasoned about and tuned
 * without touching any data access — and so it could be unit-tested directly.
 */
export function scoreTask(
  task: ITask,
  gap: FreeGap,
  ctx: ScoringContext,
): { score: number; reason: string } {
  const urgency = urgencyFactor(task.dueDate ?? null, ctx.now);
  const attendance = task.subjectId
    ? ctx.attendanceBySubject.get(task.subjectId.toString())
    : undefined;
  const weak = weakSubjectFactor(attendance);
  const fit = fitFactor(task.estimatedMinutes, gap.durationMinutes);
  const priority = PRIORITY_FACTOR[task.priority] ?? 0.5;

  const score =
    urgency * WEIGHTS.urgency +
    weak * WEIGHTS.weakSubject +
    fit * WEIGHTS.fit +
    priority * WEIGHTS.priority;

  return { score, reason: explain({ task, urgency, weak, attendance, fit, gap, ctx }) };
}

/**
 * Say *why*, in the student's own terms.
 *
 * The reason names whichever factor actually drove the ranking, rather than
 * reciting all of them — a single specific sentence is read; a list is skipped.
 */
function explain({
  task,
  urgency,
  weak,
  attendance,
  fit,
  gap,
  ctx,
}: {
  task: ITask;
  urgency: number;
  weak: number;
  attendance: number | undefined;
  fit: number;
  gap: FreeGap;
  ctx: ScoringContext;
}): string {
  if (task.dueDate && task.dueDate < ctx.now) {
    return 'Already overdue — clear this first.';
  }
  if (urgency >= 0.8) {
    const days = (task.dueDate!.getTime() - ctx.now.getTime()) / 86_400_000;
    return days < 1 ? 'Due today.' : 'Due tomorrow.';
  }
  if (weak >= 0.7 && attendance !== undefined) {
    return `You're at ${attendance.toFixed(0)}% in this subject — the weakest on your record.`;
  }
  if (task.estimatedMinutes > gap.durationMinutes) {
    return `Longer than this gap — make a start, about ${gap.durationMinutes} minutes' worth.`;
  }
  if (fit >= 0.9) {
    return `Fits this ${gap.durationMinutes}-minute gap with room to spare.`;
  }
  if (task.priority === 'high') {
    return 'You marked this high priority.';
  }
  return `A ${task.estimatedMinutes}-minute task for a ${gap.durationMinutes}-minute gap.`;
}

/* ======================== BUILD THE PLAN ======================== */

const MAX_SUGGESTIONS_PER_GAP = 3;

/**
 * Build a student's plan for a given day.
 *
 * A task is suggested in at most one gap. Without that constraint the same
 * urgent assignment would top every gap on the page, which reads as a broken
 * planner rather than an emphatic one.
 */
export async function buildDayPlan(
  studentId: string,
  date: Date = new Date(),
): Promise<DayPlan> {
  await connectDB();

  const student = await User.findById(studentId).select('classId').lean<IUser>();

  if (!student?.classId) {
    return {
      date: date.toISOString(),
      dayOfWeek: date.getDay(),
      isTeachingDay: false,
      schedule: [],
      gaps: [],
      totalFreeMinutes: 0,
      isLookahead: false,
    };
  }

  const classId = student.classId.toString();

  /**
   * If the requested day has no classes — a weekend, a holiday — roll forward to
   * the next day that does, up to a week out.
   *
   * A planner that shows an empty Sunday is technically correct and practically
   * useless: the question a student has on Sunday evening is "what does tomorrow
   * look like". `isLookahead` keeps this honest, so the page can label the day
   * it is actually showing instead of implying it is today.
   */
  let target = date;
  let schedule = await getDaySchedule(classId, target.getDay());
  let isLookahead = false;

  for (let ahead = 1; ahead <= 7 && !schedule.some((c) => c.kind === 'class'); ahead++) {
    target = new Date(date);
    target.setDate(target.getDate() + ahead);
    // A future day is planned from its start, not from the current clock time —
    // otherwise a 9pm Sunday lookahead would mark all of Monday as already past.
    target.setHours(0, 0, 0, 0);
    schedule = await getDaySchedule(classId, target.getDay());
    isLookahead = true;
  }

  if (!schedule.some((c) => c.kind === 'class')) {
    return {
      date: date.toISOString(),
      dayOfWeek: date.getDay(),
      isTeachingDay: false,
      schedule,
      gaps: [],
      totalFreeMinutes: 0,
      isLookahead: false,
    };
  }

  const gaps = dropTrailingGap(schedule, detectGaps(schedule));

  const [tasks, bySubject] = await Promise.all([
    Task.find({
      studentId: new Types.ObjectId(studentId),
      status: 'open',
    }).lean<ITask[]>(),
    getStudentBySubject(studentId),
  ]);

  const ctx: ScoringContext = {
    attendanceBySubject: new Map(bySubject.map((s) => [s.subjectId, s.percent])),
    // Urgency is always measured from the real clock, even when the schedule
    // shown is a future day — a deadline does not move because we looked ahead.
    now: date,
  };

  const subjectCodeById = new Map(bySubject.map((s) => [s.subjectId, s.subjectCode]));
  const used = new Set<string>();

  const plannedGaps: PlannedGap[] = gaps.map((gap) => {
    const ranked = tasks
      .filter((t) => !used.has(t._id.toString()))
      .map((task) => {
        const { score, reason } = scoreTask(task, gap, ctx);
        return {
          taskId: task._id.toString(),
          title: task.title,
          kind: task.kind,
          subjectCode: task.subjectId
            ? (subjectCodeById.get(task.subjectId.toString()) ?? null)
            : null,
          estimatedMinutes: task.estimatedMinutes,
          priority: task.priority,
          dueDate: task.dueDate?.toISOString() ?? null,
          score: Math.round(score * 10) / 10,
          reason,
          partial: task.estimatedMinutes > gap.durationMinutes,
        } satisfies ScoredSuggestion;
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_SUGGESTIONS_PER_GAP);

    ranked.forEach((s) => used.add(s.taskId));

    return { ...gap, active: isGapActive(gap, date), suggestions: ranked };
  });

  return {
    date: target.toISOString(),
    dayOfWeek: target.getDay(),
    isTeachingDay: true,
    schedule,
    gaps: plannedGaps,
    totalFreeMinutes: gaps.reduce((sum, g) => sum + g.durationMinutes, 0),
    isLookahead,
  };
}

/** Compact label for a gap — "10:55 AM – 12:35 PM". */
export function gapWindowLabel(gap: FreeGap): string {
  return `${formatTime(gap.start)} – ${formatTime(gap.end)}`;
}
