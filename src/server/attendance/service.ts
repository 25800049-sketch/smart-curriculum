import { Types } from 'mongoose';
import { connectDB } from '@/server/db/mongoose';
import {
  AttendanceRecord,
  AttendanceSession,
  Class,
  Subject,
  TimetableSlot,
  User,
  type IAttendanceSession,
  type IClass,
  type ISubject,
} from '@/server/db/models';
import { HttpError } from '@/server/http/response';
import { generateQrSecret, mintToken, verifyToken, peekSessionId } from './qr';
import { DEFAULT_LATE_AFTER_MINUTES, statusForScan } from './policy';
import { getPeriod } from '@/config/periods';
import type { AttendanceStatus } from '@/lib/types';

/** Midnight local — the day-grain key every attendance query uses. */
export function startOfDay(date: Date = new Date()): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/* ========================= OPEN A SESSION ========================= */

export interface OpenSessionInput {
  teacherId: string;
  classId: string;
  subjectId: string;
  periodIndex: number;
  lateAfterMinutes?: number;
}

/**
 * Open (or re-open) the attendance session for one class-period-day.
 *
 * Re-opening is deliberately idempotent. `sca_attendance_sessions` has a unique
 * index on `{classId, date, periodIndex}`, so a teacher who closes a session by
 * accident — or reloads the page, or opens it on a second device — gets the
 * *same* session back rather than a second one that would split the roster in
 * half and corrupt the day's numbers.
 */
export async function openSession(input: OpenSessionInput) {
  await connectDB();

  const period = getPeriod(input.periodIndex);
  if (!period) throw new HttpError('That period does not exist', 400);

  const subject = await Subject.findById(input.subjectId).lean<ISubject>();
  if (!subject) throw new HttpError('Subject not found', 404);

  if (subject.classId.toString() !== input.classId) {
    throw new HttpError('That subject is not taught to this class', 400);
  }

  // A teacher may only run attendance for their own subject. Without this, any
  // authenticated teacher could mark any class — the permission grants the
  // *capability*, this check scopes it to their own teaching load.
  if (subject.teacherId.toString() !== input.teacherId) {
    throw new HttpError('You do not teach this subject', 403);
  }

  const date = startOfDay();
  const expectedCount = await User.countDocuments({
    classId: new Types.ObjectId(input.classId),
    isDeleted: false,
    isActive: true,
  });

  const existing = await AttendanceSession.findOne({
    classId: new Types.ObjectId(input.classId),
    date,
    periodIndex: input.periodIndex,
  });

  if (existing) {
    existing.status = 'open';
    existing.closedAt = null;
    await existing.save();
    return existing.toObject() as IAttendanceSession;
  }

  const created = await AttendanceSession.create({
    classId: new Types.ObjectId(input.classId),
    subjectId: new Types.ObjectId(input.subjectId),
    teacherId: new Types.ObjectId(input.teacherId),
    date,
    periodIndex: input.periodIndex,
    status: 'open',
    qrSecret: generateQrSecret(),
    lateAfterMinutes: input.lateAfterMinutes ?? DEFAULT_LATE_AFTER_MINUTES,
    openedAt: new Date(),
    expectedCount,
  });

  return created.toObject() as IAttendanceSession;
}

/* ========================= CLOSE A SESSION ========================= */

/**
 * Close a session and finalize the register.
 *
 * The important step is writing an explicit `absent` row for every enrolled
 * student who never scanned. Storing absences rather than inferring them means
 * every later query — a student's percentage, a class report, the 30-day trend —
 * is a straight count over `sca_attendance_records`, with no need to reconstruct
 * "who was supposed to be here" from the timetable at read time.
 */
export async function closeSession(sessionId: string, teacherId: string) {
  await connectDB();

  const session = await AttendanceSession.findById(sessionId);
  if (!session) throw new HttpError('Session not found', 404);
  if (session.teacherId.toString() !== teacherId) {
    throw new HttpError('This is not your session', 403);
  }

  const enrolled = await User.find({
    classId: session.classId,
    isDeleted: false,
    isActive: true,
  })
    .select('_id')
    .lean();

  const marked = await AttendanceRecord.find({ sessionId: session._id })
    .select('studentId')
    .lean();
  const markedIds = new Set(marked.map((r) => r.studentId.toString()));

  const absentees = enrolled.filter((s) => !markedIds.has(s._id.toString()));

  if (absentees.length > 0) {
    await AttendanceRecord.insertMany(
      absentees.map((s) => ({
        sessionId: session._id,
        studentId: s._id,
        classId: session.classId,
        subjectId: session.subjectId,
        date: session.date,
        status: 'absent' as const,
        method: 'manual' as const,
        markedAt: new Date(),
        markedBy: new Types.ObjectId(teacherId),
      })),
      // A student who scanned in the same millisecond we computed the absentee
      // list would collide on the unique index; skip them rather than failing
      // the whole close.
      { ordered: false },
    ).catch((err: unknown) => {
      const code = (err as { code?: number })?.code;
      if (code !== 11000) throw err;
    });
  }

  session.status = 'closed';
  session.closedAt = new Date();
  await session.save();

  return { closed: true, absentMarked: absentees.length };
}

/* ============================ MARK BY QR ============================ */

export interface MarkResult {
  status: AttendanceStatus;
  alreadyMarked: boolean;
  subjectName: string;
  subjectCode: string;
  className: string;
  periodLabel: string;
  markedAt: Date;
}

/**
 * Mark the calling student present from a scanned token.
 *
 * The checks run cheapest-first and each one exists for a specific abuse:
 *
 *  1. token shape / signature  — a fabricated or stale QR
 *  2. session still open       — scanning a code left on screen after class
 *  3. student enrolled in class— a student from another section scanning a
 *                                projected code through a doorway
 *  4. unique index             — replay of a still-valid token
 */
export async function markAttendance(
  token: string,
  studentId: string,
  ipAddress?: string | null,
): Promise<MarkResult> {
  await connectDB();

  const peekedId = peekSessionId(token);
  if (!peekedId) {
    throw new HttpError('That QR code is not valid', 400, 'INVALID_QR');
  }

  // The secret is `select: false`, so it must be requested explicitly — which
  // means it can never be leaked by a route that forgot to project it away.
  const session = await AttendanceSession.findById(peekedId)
    .select('+qrSecret')
    .lean<IAttendanceSession>();

  if (!session) {
    throw new HttpError('That attendance session no longer exists', 404);
  }

  const verdict = verifyToken(token, session.qrSecret);
  if (!verdict.ok) {
    const message =
      verdict.reason === 'expired'
        ? 'That code has already refreshed. Scan the current one on screen.'
        : 'That QR code is not valid';
    throw new HttpError(message, 400, verdict.reason.toUpperCase());
  }

  if (session.status !== 'open') {
    throw new HttpError(
      'Attendance for this period has closed',
      409,
      'SESSION_CLOSED',
    );
  }

  const student = await User.findById(studentId).select('classId').lean();
  if (!student?.classId || student.classId.toString() !== session.classId.toString()) {
    throw new HttpError(
      'This session is for a different class',
      403,
      'NOT_ENROLLED',
    );
  }

  const [subject, klass] = await Promise.all([
    Subject.findById(session.subjectId).lean<ISubject>(),
    Class.findById(session.classId).lean<IClass>(),
  ]);

  const period = getPeriod(session.periodIndex);
  const now = new Date();
  const status = statusForScan(now, session.openedAt, session.lateAfterMinutes);

  const context = {
    subjectName: subject?.name ?? 'Class',
    subjectCode: subject?.code ?? '',
    className: klass?.code ?? '',
    periodLabel: period?.label ?? `Period ${session.periodIndex + 1}`,
  };

  try {
    const created = await AttendanceRecord.create({
      sessionId: session._id,
      studentId: new Types.ObjectId(studentId),
      classId: session.classId,
      subjectId: session.subjectId,
      date: session.date,
      status,
      method: 'qr',
      markedAt: now,
      ipAddress: ipAddress ?? null,
    });

    return {
      ...context,
      status: created.status,
      alreadyMarked: false,
      markedAt: created.markedAt,
    };
  } catch (err) {
    // Duplicate key — this student already has a record for this session. That
    // is a success from the user's point of view, not an error: they are marked.
    if ((err as { code?: number })?.code === 11000) {
      const existing = await AttendanceRecord.findOne({
        sessionId: session._id,
        studentId: new Types.ObjectId(studentId),
      }).lean();

      return {
        ...context,
        status: (existing?.status ?? status) as AttendanceStatus,
        alreadyMarked: true,
        markedAt: existing?.markedAt ?? now,
      };
    }
    throw err;
  }
}

/* ============================== ROSTER ============================== */

export interface RosterEntry {
  studentId: string;
  name: string;
  rollNumber: string;
  status: AttendanceStatus | null;
  markedAt: string | null;
  method: string | null;
}

/**
 * The live register: every enrolled student, with their mark if they have one.
 *
 * Built as a left join in application code rather than a `$lookup`, because the
 * roster is small (tens of students) and the two indexed queries are simpler to
 * reason about — and this runs every 2 seconds per connected teacher.
 */
export async function getRoster(sessionId: string): Promise<RosterEntry[]> {
  await connectDB();

  const session = await AttendanceSession.findById(sessionId)
    .select('classId')
    .lean();
  if (!session) throw new HttpError('Session not found', 404);

  const [students, records] = await Promise.all([
    User.find({ classId: session.classId, isDeleted: false, isActive: true })
      .select('firstName lastName rollNumber')
      .sort({ rollNumber: 1 })
      .lean(),
    AttendanceRecord.find({ sessionId: new Types.ObjectId(sessionId) })
      .select('studentId status markedAt method')
      .lean(),
  ]);

  const byStudent = new Map(records.map((r) => [r.studentId.toString(), r]));

  return students.map((s) => {
    const record = byStudent.get(s._id.toString());
    return {
      studentId: s._id.toString(),
      name: `${s.firstName} ${s.lastName}`.trim(),
      rollNumber: s.rollNumber ?? '',
      status: (record?.status as AttendanceStatus) ?? null,
      markedAt: record?.markedAt?.toISOString() ?? null,
      method: record?.method ?? null,
    };
  });
}

/* ======================== MANUAL OVERRIDE ======================== */

/**
 * Set a student's status by hand.
 *
 * Necessary because reality intrudes: a flat battery, a broken camera, an
 * approved absence. `upsert` covers both "change an existing mark" and "add one
 * for a student who never scanned", and `markedBy` records who made the call so
 * an override is always attributable.
 */
export async function overrideAttendance(
  sessionId: string,
  studentId: string,
  status: AttendanceStatus,
  teacherId: string,
) {
  await connectDB();

  const session = await AttendanceSession.findById(sessionId).lean();
  if (!session) throw new HttpError('Session not found', 404);
  if (session.teacherId.toString() !== teacherId) {
    throw new HttpError('This is not your session', 403);
  }

  await AttendanceRecord.updateOne(
    {
      sessionId: new Types.ObjectId(sessionId),
      studentId: new Types.ObjectId(studentId),
    },
    {
      $set: {
        status,
        method: 'manual',
        markedAt: new Date(),
        markedBy: new Types.ObjectId(teacherId),
      },
      $setOnInsert: {
        classId: session.classId,
        subjectId: session.subjectId,
        date: session.date,
      },
    },
    { upsert: true },
  );

  return { status };
}

/* ====================== TEACHER'S SESSION LIST ====================== */

/** Today's periods for this teacher, each annotated with its session if open. */
export async function getTeacherToday(teacherId: string) {
  await connectDB();

  const today = startOfDay();
  const dayOfWeek = today.getDay();

  const slots = await TimetableSlot.find({
    teacherId: new Types.ObjectId(teacherId),
    dayOfWeek,
  })
    .sort({ periodIndex: 1 })
    .lean();

  const [subjects, classes, sessions] = await Promise.all([
    Subject.find({ _id: { $in: slots.map((s) => s.subjectId) } }).lean<ISubject[]>(),
    Class.find({ _id: { $in: slots.map((s) => s.classId) } }).lean<IClass[]>(),
    AttendanceSession.find({
      teacherId: new Types.ObjectId(teacherId),
      date: today,
    }).lean(),
  ]);

  const subjectById = new Map(subjects.map((s) => [s._id.toString(), s]));
  const classById = new Map(classes.map((c) => [c._id.toString(), c]));
  const sessionByKey = new Map(
    sessions.map((s) => [`${s.classId.toString()}:${s.periodIndex}`, s]),
  );

  // Marked counts for every session at once, so the list is 4 queries total
  // rather than 1 + N.
  const counts = await AttendanceRecord.aggregate<{
    _id: Types.ObjectId;
    marked: number;
  }>([
    { $match: { sessionId: { $in: sessions.map((s) => s._id) } } },
    { $match: { status: { $in: ['present', 'late'] } } },
    { $group: { _id: '$sessionId', marked: { $sum: 1 } } },
  ]);
  const countBySession = new Map(counts.map((c) => [c._id.toString(), c.marked]));

  return slots.map((slot) => {
    const period = getPeriod(slot.periodIndex);
    const subject = subjectById.get(slot.subjectId.toString());
    const klass = classById.get(slot.classId.toString());
    const session = sessionByKey.get(
      `${slot.classId.toString()}:${slot.periodIndex}`,
    );

    return {
      periodIndex: slot.periodIndex,
      periodLabel: period?.label ?? '',
      start: period?.start ?? '',
      end: period?.end ?? '',
      room: slot.room ?? null,
      classId: slot.classId.toString(),
      className: klass?.code ?? '',
      subjectId: slot.subjectId.toString(),
      subjectCode: subject?.code ?? '',
      subjectName: subject?.name ?? '',
      sessionId: session?._id.toString() ?? null,
      sessionStatus: session?.status ?? null,
      markedCount: session ? (countBySession.get(session._id.toString()) ?? 0) : 0,
      expectedCount: session?.expectedCount ?? 0,
    };
  });
}

/** Recent sessions run by this teacher, for the history list. */
export async function getTeacherSessions(teacherId: string, limit = 40) {
  await connectDB();

  const sessions = await AttendanceSession.find({
    teacherId: new Types.ObjectId(teacherId),
  })
    .sort({ date: -1, periodIndex: -1 })
    .limit(limit)
    .lean();

  const [subjects, classes, counts] = await Promise.all([
    Subject.find({ _id: { $in: sessions.map((s) => s.subjectId) } }).lean<ISubject[]>(),
    Class.find({ _id: { $in: sessions.map((s) => s.classId) } }).lean<IClass[]>(),
    AttendanceRecord.aggregate<{ _id: Types.ObjectId; marked: number }>([
      { $match: { sessionId: { $in: sessions.map((s) => s._id) } } },
      { $match: { status: { $in: ['present', 'late'] } } },
      { $group: { _id: '$sessionId', marked: { $sum: 1 } } },
    ]),
  ]);

  const subjectById = new Map(subjects.map((s) => [s._id.toString(), s]));
  const classById = new Map(classes.map((c) => [c._id.toString(), c]));
  const countBySession = new Map(counts.map((c) => [c._id.toString(), c.marked]));

  return sessions.map((s) => ({
    id: s._id.toString(),
    date: s.date.toISOString(),
    periodIndex: s.periodIndex,
    periodLabel: getPeriod(s.periodIndex)?.label ?? '',
    status: s.status,
    className: classById.get(s.classId.toString())?.code ?? '',
    subjectCode: subjectById.get(s.subjectId.toString())?.code ?? '',
    subjectName: subjectById.get(s.subjectId.toString())?.name ?? '',
    markedCount: countBySession.get(s._id.toString()) ?? 0,
    expectedCount: s.expectedCount,
  }));
}

/** Session header for the live page — never includes `qrSecret`. */
export async function getSessionForTeacher(sessionId: string, teacherId: string) {
  await connectDB();

  const session = await AttendanceSession.findById(sessionId).lean();
  if (!session) throw new HttpError('Session not found', 404);
  if (session.teacherId.toString() !== teacherId) {
    throw new HttpError('This is not your session', 403);
  }

  const [subject, klass] = await Promise.all([
    Subject.findById(session.subjectId).lean<ISubject>(),
    Class.findById(session.classId).lean<IClass>(),
  ]);
  const period = getPeriod(session.periodIndex);

  return {
    id: session._id.toString(),
    status: session.status,
    date: session.date.toISOString(),
    openedAt: session.openedAt.toISOString(),
    lateAfterMinutes: session.lateAfterMinutes,
    periodIndex: session.periodIndex,
    periodLabel: period?.label ?? '',
    start: period?.start ?? '',
    end: period?.end ?? '',
    className: klass?.code ?? '',
    classId: session.classId.toString(),
    subjectCode: subject?.code ?? '',
    subjectName: subject?.name ?? '',
    expectedCount: session.expectedCount,
  };
}

/** Mint the current rotating token. Loads the secret, returns only the token. */
export async function getCurrentToken(sessionId: string, teacherId: string) {
  await connectDB();

  const session = await AttendanceSession.findById(sessionId)
    .select('+qrSecret teacherId status')
    .lean<IAttendanceSession>();

  if (!session) throw new HttpError('Session not found', 404);
  if (session.teacherId.toString() !== teacherId) {
    throw new HttpError('This is not your session', 403);
  }
  if (session.status !== 'open') {
    throw new HttpError('This session is closed', 409, 'SESSION_CLOSED');
  }

  const minted = mintToken(sessionId, session.qrSecret);
  return { token: minted.token, expiresAt: minted.expiresAt };
}
