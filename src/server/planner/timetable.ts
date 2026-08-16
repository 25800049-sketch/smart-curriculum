import { Types } from 'mongoose';
import { connectDB } from '@/server/db/mongoose';
import {
  Class,
  Subject,
  TimetableSlot,
  User,
  type IClass,
  type ISubject,
  type IUser,
} from '@/server/db/models';
import { PERIOD_GRID, WORKING_DAYS } from '@/config/periods';
import { detectGaps, type DayCell } from './free-periods';

/**
 * Whole-week timetable assembly.
 *
 * Built as a dense grid — every working day × every period, including the empty
 * cells — because the empty cells are the product. A sparse list of classes
 * would force every consumer to reconstruct the gaps, and they would each do it
 * slightly differently.
 */

export interface WeekDay {
  dayOfWeek: number;
  cells: DayCell[];
  freeMinutes: number;
}

export interface WeekTimetable {
  days: WeekDay[];
  periods: typeof PERIOD_GRID;
  totalClasses: number;
  totalFreeMinutes: number;
  contextLabel: string;
}

/** A student's week: their class's grid. */
export async function getStudentWeek(studentId: string): Promise<WeekTimetable> {
  await connectDB();

  const student = await User.findById(studentId).select('classId').lean<IUser>();
  if (!student?.classId) return emptyWeek('No class assigned');

  const klass = await Class.findById(student.classId).lean<IClass>();
  return buildWeekForClass(student.classId.toString(), klass?.code ?? '');
}

export async function buildWeekForClass(
  classId: string,
  label: string,
): Promise<WeekTimetable> {
  await connectDB();

  const slots = await TimetableSlot.find({
    classId: new Types.ObjectId(classId),
  }).lean();

  const [subjects, teachers] = await Promise.all([
    Subject.find({ _id: { $in: slots.map((s) => s.subjectId) } }).lean<ISubject[]>(),
    User.find({ _id: { $in: slots.map((s) => s.teacherId) } })
      .select('firstName lastName')
      .lean<IUser[]>(),
  ]);

  const subjectById = new Map(subjects.map((s) => [s._id.toString(), s]));
  const teacherById = new Map(teachers.map((t) => [t._id.toString(), t]));

  // Keyed lookup so building the grid is O(days × periods), not O(days × periods × slots).
  const slotByKey = new Map(
    slots.map((s) => [`${s.dayOfWeek}:${s.periodIndex}`, s]),
  );

  const days: WeekDay[] = WORKING_DAYS.map((dayOfWeek) => {
    const cells: DayCell[] = PERIOD_GRID.map((period) => {
      const slot = slotByKey.get(`${dayOfWeek}:${period.index}`);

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
        teacherName: teacher ? `${teacher.firstName} ${teacher.lastName}`.trim() : '',
        room: slot.room ?? null,
      };
    });

    return {
      dayOfWeek,
      cells,
      freeMinutes: detectGaps(cells).reduce((sum, g) => sum + g.durationMinutes, 0),
    };
  });

  return {
    days,
    periods: PERIOD_GRID,
    totalClasses: slots.length,
    totalFreeMinutes: days.reduce((sum, d) => sum + d.freeMinutes, 0),
    contextLabel: label,
  };
}

/**
 * A teacher's week: only the periods they teach.
 *
 * Their gaps are genuinely different from a student's — a teacher's empty
 * period is preparation or office hours, not study time — so free minutes are
 * reported but no suggestions are attached.
 */
export async function getTeacherWeek(teacherId: string): Promise<WeekTimetable> {
  await connectDB();

  const slots = await TimetableSlot.find({
    teacherId: new Types.ObjectId(teacherId),
  }).lean();

  const [subjects, classes] = await Promise.all([
    Subject.find({ _id: { $in: slots.map((s) => s.subjectId) } }).lean<ISubject[]>(),
    Class.find({ _id: { $in: slots.map((s) => s.classId) } }).lean<IClass[]>(),
  ]);

  const subjectById = new Map(subjects.map((s) => [s._id.toString(), s]));
  const classById = new Map(classes.map((c) => [c._id.toString(), c]));
  const slotByKey = new Map(slots.map((s) => [`${s.dayOfWeek}:${s.periodIndex}`, s]));

  const days: WeekDay[] = WORKING_DAYS.map((dayOfWeek) => {
    const cells: DayCell[] = PERIOD_GRID.map((period) => {
      const slot = slotByKey.get(`${dayOfWeek}:${period.index}`);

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

      return {
        kind: 'class',
        periodIndex: period.index,
        label: period.label,
        start: period.start,
        end: period.end,
        subjectId: slot.subjectId.toString(),
        subjectCode: subject?.code ?? '',
        subjectName: subject?.name ?? '',
        // For a teacher, the useful third line is which class they're facing.
        teacherName: classById.get(slot.classId.toString())?.code ?? '',
        room: slot.room ?? null,
      };
    });

    return {
      dayOfWeek,
      cells,
      freeMinutes: detectGaps(cells).reduce((sum, g) => sum + g.durationMinutes, 0),
    };
  });

  return {
    days,
    periods: PERIOD_GRID,
    totalClasses: slots.length,
    totalFreeMinutes: days.reduce((sum, d) => sum + d.freeMinutes, 0),
    contextLabel: 'Your teaching week',
  };
}

function emptyWeek(label: string): WeekTimetable {
  return {
    days: WORKING_DAYS.map((dayOfWeek) => ({
      dayOfWeek,
      cells: PERIOD_GRID.map((p) => ({
        kind: 'free' as const,
        periodIndex: p.index,
        label: p.label,
        start: p.start,
        end: p.end,
      })),
      freeMinutes: 0,
    })),
    periods: PERIOD_GRID,
    totalClasses: 0,
    totalFreeMinutes: 0,
    contextLabel: label,
  };
}
