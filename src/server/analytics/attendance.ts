import { Types } from 'mongoose';
import { connectDB } from '@/server/db/mongoose';
import {
  AttendanceRecord,
  Class,
  Subject,
  User,
  type IClass,
  type ISubject,
} from '@/server/db/models';
import { ATTENDANCE_RISK_THRESHOLD } from '@/lib/constants';

/**
 * Attendance aggregations.
 *
 * All of these run in Mongo rather than in Node. Pulling 3,000+ records into
 * the app to reduce them would work at demo scale and fall over at institution
 * scale; the pipelines below stay proportional to the *result* size instead.
 *
 * The `present`/`late`/`absent` → percentage rule is expressed once, here, as a
 * reusable `$cond` fragment, so every screen computes the number the same way.
 */

/** Counts a record as attended. Mirrors `attendance/policy.ts` in aggregation form. */
const ATTENDED_COND = {
  $cond: [{ $in: ['$status', ['present', 'late']] }, 1, 0],
};

/** Excused absences leave the denominator entirely — neither help nor hurt. */
const COUNTED_COND = {
  $cond: [{ $eq: ['$status', 'excused'] }, 0, 1],
};

function pct(attended: string, total: string) {
  return {
    $cond: [
      { $eq: [total, 0] },
      0,
      { $round: [{ $multiply: [{ $divide: [attended, total] }, 100] }, 1] },
    ],
  };
}

/* ======================= ONE STUDENT, OVERALL ======================= */

export interface StudentSummary {
  percent: number;
  attended: number;
  total: number;
  present: number;
  late: number;
  absent: number;
  atRisk: boolean;
}

export async function getStudentSummary(
  studentId: string,
): Promise<StudentSummary> {
  await connectDB();

  const [row] = await AttendanceRecord.aggregate([
    { $match: { studentId: new Types.ObjectId(studentId) } },
    {
      $group: {
        _id: null,
        total: { $sum: COUNTED_COND },
        attended: { $sum: ATTENDED_COND },
        present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
        late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
        absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
      },
    },
    { $addFields: { percent: pct('$attended', '$total') } },
  ]);

  const summary = row ?? {
    percent: 0,
    attended: 0,
    total: 0,
    present: 0,
    late: 0,
    absent: 0,
  };

  return { ...summary, atRisk: summary.percent < ATTENDANCE_RISK_THRESHOLD };
}

/* ===================== ONE STUDENT, PER SUBJECT ===================== */

export interface SubjectBreakdown {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  percent: number;
  attended: number;
  total: number;
  atRisk: boolean;
}

export async function getStudentBySubject(
  studentId: string,
): Promise<SubjectBreakdown[]> {
  await connectDB();

  const rows = await AttendanceRecord.aggregate([
    { $match: { studentId: new Types.ObjectId(studentId) } },
    {
      $group: {
        _id: '$subjectId',
        total: { $sum: COUNTED_COND },
        attended: { $sum: ATTENDED_COND },
      },
    },
    { $addFields: { percent: pct('$attended', '$total') } },
    { $sort: { percent: 1 } }, // weakest first — that is what needs action
  ]);

  const subjects = await Subject.find({
    _id: { $in: rows.map((r) => r._id) },
  }).lean<ISubject[]>();
  const byId = new Map(subjects.map((s) => [s._id.toString(), s]));

  return rows.map((r) => ({
    subjectId: r._id.toString(),
    subjectCode: byId.get(r._id.toString())?.code ?? '',
    subjectName: byId.get(r._id.toString())?.name ?? '',
    percent: r.percent,
    attended: r.attended,
    total: r.total,
    atRisk: r.percent < ATTENDANCE_RISK_THRESHOLD,
  }));
}

/* ========================== DAILY TREND ========================== */

export interface TrendPoint {
  date: string; // yyyy-mm-dd
  percent: number;
  attended: number;
  total: number;
}

/**
 * Day-by-day attendance over a window.
 *
 * Scoped by an optional student or class filter, so the same pipeline backs the
 * student's personal trend, a teacher's class trend, and the institution-wide
 * trend — three screens, one query shape.
 */
export async function getDailyTrend(
  filter: { studentId?: string; classId?: string } = {},
  days = 30,
): Promise<TrendPoint[]> {
  await connectDB();

  const since = new Date();
  since.setDate(since.getDate() - days);
  since.setHours(0, 0, 0, 0);

  const match: Record<string, unknown> = { date: { $gte: since } };
  if (filter.studentId) match.studentId = new Types.ObjectId(filter.studentId);
  if (filter.classId) match.classId = new Types.ObjectId(filter.classId);

  const rows = await AttendanceRecord.aggregate([
    { $match: match },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
        total: { $sum: COUNTED_COND },
        attended: { $sum: ATTENDED_COND },
      },
    },
    { $addFields: { percent: pct('$attended', '$total') } },
    { $sort: { _id: 1 } },
  ]);

  return rows.map((r) => ({
    date: r._id,
    percent: r.percent,
    attended: r.attended,
    total: r.total,
  }));
}

/* ========================= CLASS SUMMARY ========================= */

export interface ClassSummary {
  classId: string;
  classCode: string;
  className: string;
  percent: number;
  studentCount: number;
  atRiskCount: number;
}

/** One row per class. `classIds` scopes it to a teacher's own classes. */
export async function getClassSummaries(
  classIds?: string[],
): Promise<ClassSummary[]> {
  await connectDB();

  const match: Record<string, unknown> = {};
  if (classIds?.length) {
    match.classId = { $in: classIds.map((id) => new Types.ObjectId(id)) };
  }

  /**
   * Two-stage grouping: first per (class, student) to get each student's own
   * percentage, then per class. Grouping straight to the class would give the
   * ratio of all records — which silently weights students who attended more
   * periods more heavily, and hides the at-risk count entirely.
   */
  const rows = await AttendanceRecord.aggregate([
    ...(Object.keys(match).length ? [{ $match: match }] : []),
    {
      $group: {
        _id: { classId: '$classId', studentId: '$studentId' },
        total: { $sum: COUNTED_COND },
        attended: { $sum: ATTENDED_COND },
      },
    },
    { $addFields: { studentPercent: pct('$attended', '$total') } },
    {
      $group: {
        _id: '$_id.classId',
        studentCount: { $sum: 1 },
        percent: { $avg: '$studentPercent' },
        atRiskCount: {
          $sum: {
            $cond: [{ $lt: ['$studentPercent', ATTENDANCE_RISK_THRESHOLD] }, 1, 0],
          },
        },
      },
    },
    { $addFields: { percent: { $round: ['$percent', 1] } } },
    { $sort: { percent: 1 } },
  ]);

  const classes = await Class.find({ _id: { $in: rows.map((r) => r._id) } }).lean<
    IClass[]
  >();
  const byId = new Map(classes.map((c) => [c._id.toString(), c]));

  return rows.map((r) => ({
    classId: r._id.toString(),
    classCode: byId.get(r._id.toString())?.code ?? '',
    className: byId.get(r._id.toString())?.name ?? '',
    percent: r.percent,
    studentCount: r.studentCount,
    atRiskCount: r.atRiskCount,
  }));
}

/* ======================= STUDENT LEAGUE TABLE ======================= */

export interface StudentRow {
  studentId: string;
  name: string;
  rollNumber: string;
  classCode: string;
  percent: number;
  attended: number;
  total: number;
  atRisk: boolean;
}

/** Per-student rows for a class (teacher) or the whole institution (admin). */
export async function getStudentRows(
  filter: { classId?: string; classIds?: string[] } = {},
): Promise<StudentRow[]> {
  await connectDB();

  const match: Record<string, unknown> = {};
  if (filter.classId) match.classId = new Types.ObjectId(filter.classId);
  else if (filter.classIds?.length) {
    match.classId = { $in: filter.classIds.map((id) => new Types.ObjectId(id)) };
  }

  const rows = await AttendanceRecord.aggregate([
    ...(Object.keys(match).length ? [{ $match: match }] : []),
    {
      $group: {
        _id: '$studentId',
        classId: { $first: '$classId' },
        total: { $sum: COUNTED_COND },
        attended: { $sum: ATTENDED_COND },
      },
    },
    { $addFields: { percent: pct('$attended', '$total') } },
    { $sort: { percent: 1 } },
  ]);

  const [students, classes] = await Promise.all([
    User.find({ _id: { $in: rows.map((r) => r._id) } })
      .select('firstName lastName rollNumber classId')
      .lean(),
    Class.find({ _id: { $in: rows.map((r) => r.classId) } }).lean<IClass[]>(),
  ]);

  const studentById = new Map(students.map((s) => [s._id.toString(), s]));
  const classById = new Map(classes.map((c) => [c._id.toString(), c]));

  return rows.map((r) => {
    const student = studentById.get(r._id.toString());
    return {
      studentId: r._id.toString(),
      name: student ? `${student.firstName} ${student.lastName}`.trim() : 'Unknown',
      rollNumber: student?.rollNumber ?? '',
      classCode: classById.get(r.classId?.toString() ?? '')?.code ?? '',
      percent: r.percent,
      attended: r.attended,
      total: r.total,
      atRisk: r.percent < ATTENDANCE_RISK_THRESHOLD,
    };
  });
}

/* ==================== STUDENT'S RECENT RECORDS ==================== */

export interface RecordRow {
  date: string;
  status: string;
  method: string;
  subjectCode: string;
  subjectName: string;
  markedAt: string | null;
}

export async function getStudentRecords(
  studentId: string,
  limit = 60,
): Promise<RecordRow[]> {
  await connectDB();

  const records = await AttendanceRecord.find({
    studentId: new Types.ObjectId(studentId),
  })
    .sort({ date: -1, markedAt: -1 })
    .limit(limit)
    .lean();

  const subjects = await Subject.find({
    _id: { $in: records.map((r) => r.subjectId) },
  }).lean<ISubject[]>();
  const byId = new Map(subjects.map((s) => [s._id.toString(), s]));

  return records.map((r) => ({
    date: r.date.toISOString(),
    status: r.status,
    method: r.method,
    subjectCode: byId.get(r.subjectId.toString())?.code ?? '',
    subjectName: byId.get(r.subjectId.toString())?.name ?? '',
    markedAt: r.markedAt?.toISOString() ?? null,
  }));
}

/* ===================== INSTITUTION HEADLINES ===================== */

export interface InstitutionSummary {
  overallPercent: number;
  studentCount: number;
  atRiskCount: number;
  sessionsToday: number;
  recordsToday: number;
}

export async function getInstitutionSummary(): Promise<InstitutionSummary> {
  await connectDB();

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [perStudent, todayRows] = await Promise.all([
    AttendanceRecord.aggregate([
      {
        $group: {
          _id: '$studentId',
          total: { $sum: COUNTED_COND },
          attended: { $sum: ATTENDED_COND },
        },
      },
      { $addFields: { percent: pct('$attended', '$total') } },
      {
        $group: {
          _id: null,
          studentCount: { $sum: 1 },
          overallPercent: { $avg: '$percent' },
          atRiskCount: {
            $sum: {
              $cond: [{ $lt: ['$percent', ATTENDANCE_RISK_THRESHOLD] }, 1, 0],
            },
          },
        },
      },
    ]),
    AttendanceRecord.aggregate([
      { $match: { date: today } },
      {
        $group: {
          _id: null,
          records: { $sum: 1 },
          sessions: { $addToSet: '$sessionId' },
        },
      },
    ]),
  ]);

  return {
    overallPercent: Math.round((perStudent[0]?.overallPercent ?? 0) * 10) / 10,
    studentCount: perStudent[0]?.studentCount ?? 0,
    atRiskCount: perStudent[0]?.atRiskCount ?? 0,
    sessionsToday: todayRows[0]?.sessions?.length ?? 0,
    recordsToday: todayRows[0]?.records ?? 0,
  };
}
