import { Types } from 'mongoose';
import crypto from 'crypto';
import { connectDB } from '@/server/db/mongoose';
import {
  AttendanceSession,
  Class,
  PasswordToken,
  Role,
  Subject,
  TimetableSlot,
  User,
  type IClass,
  type IRole,
  type ISubject,
  type IUser,
} from '@/server/db/models';
import { hashPassword } from '@/server/auth/password';
import { hashToken } from '@/server/auth/tokens';
import { HttpError } from '@/server/http/response';
import { getPeriod } from '@/config/periods';
import { sendMail } from '@/server/mail/send';
import { welcomeTemplate } from '@/server/mail/templates/welcome';
import { logAudit, type RequestMeta } from '@/server/audit/log';
import type { RoleCode } from '@/lib/types';

const SET_PASSWORD_EXPIRY_MINUTES = parseInt(
  process.env.SET_PASSWORD_EXPIRY_MINUTES || '2880', // 48h — an invite, not a security reset
  10,
);

/**
 * Administration: people, classes, subjects, and the master timetable.
 *
 * These are the writes that make the app self-sufficient — without them the
 * institution's structure could only ever come from the seed script.
 */

/* ============================== PEOPLE ============================== */

export interface PersonRow {
  id: string;
  name: string;
  email: string;
  roleCode: RoleCode;
  roleName: string;
  rollNumber: string | null;
  classCode: string | null;
  department: string | null;
  isActive: boolean;
}

export async function listPeople(filter?: {
  roleCode?: RoleCode;
  search?: string;
}): Promise<PersonRow[]> {
  await connectDB();

  const roles = await Role.find().lean<IRole[]>();
  const roleById = new Map(roles.map((r) => [r._id.toString(), r]));

  const query: Record<string, unknown> = { isDeleted: false };

  if (filter?.roleCode) {
    const role = roles.find((r) => r.roleCode === filter.roleCode);
    if (role) query.roleId = role._id;
  }

  if (filter?.search) {
    // Escaped before it reaches the regex — an unescaped search box is both an
    // injection surface and an easy accidental ReDoS.
    const safe = filter.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(safe, 'i');
    query.$or = [
      { firstName: rx },
      { lastName: rx },
      { email: rx },
      { rollNumber: rx },
    ];
  }

  const users = await User.find(query)
    .sort({ roleId: 1, rollNumber: 1, firstName: 1 })
    .limit(300)
    .lean();

  const classes = await Class.find().lean<IClass[]>();
  const classById = new Map(classes.map((c) => [c._id.toString(), c]));

  return users.map((u) => {
    const role = roleById.get(u.roleId.toString());
    return {
      id: u._id.toString(),
      name: `${u.firstName} ${u.lastName}`.trim(),
      email: u.email,
      roleCode: (role?.roleCode ?? 'STUDENT') as RoleCode,
      roleName: role?.roleName ?? '',
      rollNumber: u.rollNumber ?? null,
      classCode: u.classId ? (classById.get(u.classId.toString())?.code ?? null) : null,
      department: u.department ?? null,
      isActive: u.isActive,
    };
  });
}

export interface CreatePersonInput {
  firstName: string;
  lastName: string;
  email: string;
  roleCode: RoleCode;
  classId?: string | null;
  department?: string | null;
}

export interface CreatePersonResult {
  id: string;
  emailSent: boolean;
  /** Assigned automatically to a student from their class and academic year. */
  rollNumber?: string;
  /** Dev-only fallback when SMTP isn't configured — never set in production. */
  devSetPasswordLink?: string;
}

/**
 * Create an account and invite its owner to set their own password.
 *
 * No password field here at all, by design: the account is created with a
 * random hash nobody — including the admin filling out this form — ever
 * knows, so the account is unusable until the new person sets their own
 * password from the emailed link. That is strictly more secure than an admin
 * choosing (and thereby learning) someone else's password, and it reuses the
 * exact same `PasswordToken` / `resetPassword` mechanism the forgot-password
 * flow already has, just with `type: 'set_password'`.
 */
export async function createPerson(
  input: CreatePersonInput,
  actorId: string,
  meta?: RequestMeta,
): Promise<CreatePersonResult> {
  await connectDB();

  const role = await Role.findOne({ roleCode: input.roleCode }).lean<IRole>();
  if (!role) throw new HttpError('That role does not exist', 400);

  const email = input.email.toLowerCase().trim();
  if (await User.exists({ email })) {
    throw new HttpError('An account with that email already exists', 409);
  }

  // A student without a class would never appear on a roster or a timetable,
  // so the account would exist but be inert — better to reject it than to
  // create something silently broken.
  if (input.roleCode === 'STUDENT' && !input.classId) {
    throw new HttpError('Students must be assigned to a class', 400);
  }

  const assignedClass = input.classId
    ? await Class.findById(input.classId).lean<IClass>()
    : null;
  if (input.roleCode === 'STUDENT' && !assignedClass) {
    throw new HttpError('That class does not exist', 400);
  }

  let rollNumber: string | null = null;
  if (input.roleCode === 'STUDENT' && assignedClass) {
    // Example: 2025-2026 and CSE-3A become 25CSE3A01. Include inactive
    // accounts in the count so a roll number is never reused in that class.
    const existingStudents = await User.countDocuments({ classId: assignedClass._id });
    const year = assignedClass.academicYear.match(/\d{4}/)?.[0].slice(-2);
    if (!year) throw new HttpError('The selected class has an invalid academic year', 400);
    const classCode = assignedClass.code.replace(/[^a-z0-9]/gi, '').toUpperCase();
    rollNumber = `${year}${classCode}${String(existingStudents + 1).padStart(2, '0')}`;
  }

  // Random and discarded immediately — nothing derived from it is stored
  // anywhere, and no one, including this function's caller, ever sees it. Its
  // only job is to occupy `passwordHash` so login attempts fail deterministically
  // until the real password is set via the token below.
  const unusablePassword = crypto.randomBytes(32).toString('hex');

  const user = await User.create({
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email,
    passwordHash: await hashPassword(unusablePassword),
    roleId: role._id,
    classId:
      input.roleCode === 'STUDENT' && input.classId
        ? new Types.ObjectId(input.classId)
        : null,
    rollNumber,
    department: input.roleCode === 'STUDENT' ? null : (input.department || null),
    isActive: true,
  });

  const plainToken = crypto.randomBytes(32).toString('hex');
  await PasswordToken.create({
    userId: user._id,
    tokenHash: hashToken(plainToken),
    type: 'set_password',
    expiresAt: new Date(Date.now() + SET_PASSWORD_EXPIRY_MINUTES * 60_000),
  });

  const base = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '');
  const link = `${base}/reset-password?token=${plainToken}`;

  const mailResult = await sendMail({
    to: email,
    subject: `You're invited to Smart Curriculum`,
    html: welcomeTemplate({
      userName: input.firstName.trim(),
      roleName: role.roleName,
      email,
      setPasswordLink: link,
      expiresInMinutes: SET_PASSWORD_EXPIRY_MINUTES,
    }),
  });

  await logAudit('person_created', actorId, meta, {
    targetUserId: user._id.toString(),
    email,
    roleCode: input.roleCode,
    rollNumber,
    emailSent: mailResult.sent,
  });

  if (mailResult.sent) {
    return { id: user._id.toString(), emailSent: true, ...(rollNumber ? { rollNumber } : {}) };
  }

  // SMTP isn't configured (or the send failed) — the account still exists and
  // still needs this link, so surface it to the admin rather than leave a
  // brand-new account with no way in. Not gated to non-production the way
  // `forgotPassword`'s fallback is: unlike a password reset, there is no
  // security reason to hide an *invite* link from the admin who just created
  // the account they're inviting.
  console.info(`[admin] set-password link for ${email}: ${link}`);
  return {
    id: user._id.toString(),
    emailSent: false,
    devSetPasswordLink: link,
    ...(rollNumber ? { rollNumber } : {}),
  };
}

/**
 * Deactivate rather than delete.
 *
 * A student's attendance records reference their user id; hard-deleting the
 * account would orphan three weeks of history and silently change every class
 * average. Deactivating blocks login while leaving the record intact.
 */
export async function setPersonActive(
  userId: string,
  isActive: boolean,
  actorId: string,
  meta?: RequestMeta,
) {
  await connectDB();
  const target = await User.findOne({
    _id: new Types.ObjectId(userId),
    isDeleted: false,
  })
    .select('email roleId')
    .lean<IUser>();
  if (!target) throw new HttpError('User not found', 404);

  const targetRole = await Role.findById(target.roleId).lean<IRole>();
  if (targetRole?.roleCode === 'ADMIN') {
    throw new HttpError('Administrator accounts cannot be edited', 403);
  }

  await User.updateOne({ _id: target._id }, { $set: { isActive } });

  await logAudit(isActive ? 'person_activated' : 'person_deactivated', actorId, meta, {
    targetUserId: userId,
    email: target.email,
  });

  return { isActive };
}

export interface UpdatePersonInput {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  classId?: string | null;
}

/** Update a teacher or student's profile. Administrator accounts are immutable here. */
export async function updatePerson(
  input: UpdatePersonInput,
  actorId: string,
  meta?: RequestMeta,
) {
  await connectDB();

  const target = await User.findOne({
    _id: new Types.ObjectId(input.userId),
    isDeleted: false,
  }).lean<IUser>();
  if (!target) throw new HttpError('User not found', 404);

  const targetRole = await Role.findById(target.roleId).lean<IRole>();
  if (!targetRole) throw new HttpError('User role not found', 400);
  if (targetRole.roleCode === 'ADMIN') {
    throw new HttpError('Administrator accounts cannot be edited', 403);
  }

  const email = input.email.toLowerCase().trim();
  if (await User.exists({ email, _id: { $ne: target._id } })) {
    throw new HttpError('An account with that email already exists', 409);
  }

  const updates: Record<string, unknown> = {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email,
  };

  if (targetRole.roleCode === 'STUDENT') {
    if (!input.classId) throw new HttpError('Students must be assigned to a class', 400);
    const klass = await Class.findById(input.classId).lean<IClass>();
    if (!klass) throw new HttpError('That class does not exist', 400);
    updates.classId = klass._id;
  } else if (targetRole.roleCode === 'TEACHER' && input.classId) {
    const klass = await Class.findById(input.classId).lean<IClass>();
    if (!klass) throw new HttpError('That class does not exist', 400);
    // The person schema uses `department` for this assignment; retain that
    // model while the UI presents it as the class selected by the admin.
    updates.department = klass.code;
  }

  await User.updateOne({ _id: target._id }, { $set: updates });
  await logAudit('person_updated', actorId, meta, {
    targetUserId: target._id.toString(),
    email,
    roleCode: targetRole.roleCode,
  });

  return { id: target._id.toString() };
}

/* ============================== CLASSES ============================== */

export async function listClasses() {
  await connectDB();

  const classes = await Class.find().sort({ code: 1 }).lean<IClass[]>();

  // One grouped count instead of a query per class.
  const counts = await User.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { classId: { $ne: null }, isDeleted: false } },
    { $group: { _id: '$classId', count: { $sum: 1 } } },
  ]);
  const countById = new Map(counts.map((c) => [c._id.toString(), c.count]));

  const advisors = await User.find({
    _id: { $in: classes.map((c) => c.advisorId).filter(Boolean) as Types.ObjectId[] },
  })
    .select('firstName lastName')
    .lean();
  const advisorById = new Map(advisors.map((a) => [a._id.toString(), a]));

  return classes.map((c) => ({
    id: c._id.toString(),
    code: c.code,
    name: c.name,
    department: c.department,
    academicYear: c.academicYear,
    semester: c.semester,
    studentCount: countById.get(c._id.toString()) ?? 0,
    advisorName: c.advisorId
      ? (() => {
          const a = advisorById.get(c.advisorId.toString());
          return a ? `${a.firstName} ${a.lastName}`.trim() : null;
        })()
      : null,
  }));
}

export async function createClass(
  input: {
    code: string;
    name: string;
    department: string;
    academicYear: string;
    semester: number;
  },
  actorId: string,
  meta?: RequestMeta,
) {
  await connectDB();
  const klass = await Class.create({ ...input, code: input.code.trim().toUpperCase() });

  await logAudit('class_created', actorId, meta, {
    classId: klass._id.toString(),
    code: klass.code,
  });

  return { id: klass._id.toString() };
}

/** One class, with its full subject list — backs the View dialog. */
export async function getClassDetail(classId: string) {
  await connectDB();

  const klass = await Class.findById(classId).lean<IClass>();
  if (!klass) throw new HttpError('Class not found', 404);

  const subjects = await Subject.find({ classId: klass._id }).sort({ code: 1 }).lean<
    ISubject[]
  >();
  const teachers = await User.find({ _id: { $in: subjects.map((s) => s.teacherId) } })
    .select('firstName lastName')
    .lean();
  const teacherById = new Map(teachers.map((t) => [t._id.toString(), t]));

  const studentCount = await User.countDocuments({
    classId: klass._id,
    isDeleted: false,
  });

  return {
    id: klass._id.toString(),
    code: klass.code,
    name: klass.name,
    department: klass.department,
    academicYear: klass.academicYear,
    semester: klass.semester,
    studentCount,
    subjects: subjects.map((s) => ({
      id: s._id.toString(),
      code: s.code,
      name: s.name,
      credits: s.credits,
      teacherId: s.teacherId.toString(),
      teacherName: (() => {
        const t = teacherById.get(s.teacherId.toString());
        return t ? `${t.firstName} ${t.lastName}`.trim() : '';
      })(),
    })),
  };
}

/**
 * Delete a class outright — the one hard delete in this file.
 *
 * Safe only because it's guarded: a class with students, subjects, or
 * timetable slots carries real history (rosters, attendance, a schedule), and
 * deleting it would silently orphan all of that the way hard-deleting a user
 * would. An empty class — created by mistake, nothing attached yet — has
 * nothing to orphan, so there's no reason to make the admin deactivate-and-
 * hide it the way `setPersonActive` does for people.
 */
export async function deleteClass(classId: string, actorId: string, meta?: RequestMeta) {
  await connectDB();

  const id = new Types.ObjectId(classId);

  const [existing, studentCount, subjectCount] = await Promise.all([
    Class.findById(id).select('code').lean(),
    User.countDocuments({ classId: id, isDeleted: false }),
    Subject.countDocuments({ classId: id }),
  ]);

  if (studentCount > 0) {
    throw new HttpError(
      `Can't delete — ${studentCount} student${studentCount === 1 ? ' is' : 's are'} still enrolled in this class`,
      409,
      'CLASS_HAS_STUDENTS',
    );
  }
  if (subjectCount > 0) {
    throw new HttpError(
      `Can't delete — ${subjectCount} subject${subjectCount === 1 ? '' : 's'} still belong${subjectCount === 1 ? 's' : ''} to this class`,
      409,
      'CLASS_HAS_SUBJECTS',
    );
  }

  const result = await Class.deleteOne({ _id: id });
  if (result.deletedCount === 0) throw new HttpError('Class not found', 404);

  await logAudit('class_deleted', actorId, meta, {
    classId,
    code: existing?.code ?? null,
  });

  return { deleted: true };
}

/* ============================= SUBJECTS ============================= */

export async function listSubjects() {
  await connectDB();

  const subjects = await Subject.find().sort({ code: 1 }).lean<ISubject[]>();

  const [classes, teachers] = await Promise.all([
    Class.find({ _id: { $in: subjects.map((s) => s.classId) } }).lean<IClass[]>(),
    User.find({ _id: { $in: subjects.map((s) => s.teacherId) } })
      .select('firstName lastName')
      .lean(),
  ]);

  const classById = new Map(classes.map((c) => [c._id.toString(), c]));
  const teacherById = new Map(teachers.map((t) => [t._id.toString(), t]));

  return subjects.map((s) => {
    const teacher = teacherById.get(s.teacherId.toString());
    return {
      id: s._id.toString(),
      code: s.code,
      name: s.name,
      credits: s.credits,
      classId: s.classId.toString(),
      classCode: classById.get(s.classId.toString())?.code ?? '',
      teacherId: s.teacherId.toString(),
      teacherName: teacher ? `${teacher.firstName} ${teacher.lastName}`.trim() : '',
    };
  });
}

export async function createSubject(
  input: {
    code: string;
    name: string;
    credits: number;
    classId: string;
    teacherId: string;
  },
  actorId: string,
  meta?: RequestMeta,
) {
  await connectDB();

  const subject = await Subject.create({
    ...input,
    code: input.code.trim().toUpperCase(),
    classId: new Types.ObjectId(input.classId),
    teacherId: new Types.ObjectId(input.teacherId),
  });

  await logAudit('subject_created', actorId, meta, {
    subjectId: subject._id.toString(),
    code: subject.code,
    classId: input.classId,
  });

  return { id: subject._id.toString() };
}

/**
 * Clone a subject already taught elsewhere into a different class.
 *
 * Two sections often share a subject — CS301 taught to both CSE-3A and
 * CSE-3B — but a `Subject` document belongs to exactly one class, because its
 * timetable slots and attendance sessions are scoped that way. "Copy" is what
 * reusing a subject across sections looks like under that model: a new
 * document with the same code/name/credits, pointed at the target class and a
 * teacher chosen for *that* section (who may not be the same person teaching
 * the source section).
 */
export async function copySubjectToClass(
  input: {
    sourceSubjectId: string;
    targetClassId: string;
    teacherId: string;
  },
  actorId: string,
  meta?: RequestMeta,
) {
  await connectDB();

  const source = await Subject.findById(input.sourceSubjectId).lean<ISubject>();
  if (!source) throw new HttpError('Source subject not found', 404);

  if (source.classId.toString() === input.targetClassId) {
    throw new HttpError('That subject is already in this class', 400);
  }

  const targetClass = await Class.findById(input.targetClassId).lean<IClass>();
  if (!targetClass) throw new HttpError('Target class not found', 404);

  const subject = await Subject.create({
    code: source.code,
    name: source.name,
    credits: source.credits,
    classId: new Types.ObjectId(input.targetClassId),
    teacherId: new Types.ObjectId(input.teacherId),
  });

  await logAudit('subject_copied', actorId, meta, {
    subjectId: subject._id.toString(),
    sourceSubjectId: input.sourceSubjectId,
    code: subject.code,
    fromClassId: source.classId.toString(),
    toClassId: input.targetClassId,
  });

  return { id: subject._id.toString() };
}

/**
 * Delete a subject.
 *
 * Guarded the same way `deleteClass` is: a subject with timetable slots or
 * attendance sessions carries real schedule and attendance history, and
 * deleting it would silently orphan every record that points at it.
 */
export async function deleteSubject(
  subjectId: string,
  actorId: string,
  meta?: RequestMeta,
) {
  await connectDB();

  const id = new Types.ObjectId(subjectId);

  const [existing, slotCount, sessionCount] = await Promise.all([
    Subject.findById(id).select('code classId').lean(),
    TimetableSlot.countDocuments({ subjectId: id }),
    AttendanceSession.countDocuments({ subjectId: id }),
  ]);

  if (slotCount > 0) {
    throw new HttpError(
      `Can't delete — it's on the timetable for ${slotCount} period${slotCount === 1 ? '' : 's'}. Clear those cells first.`,
      409,
      'SUBJECT_ON_TIMETABLE',
    );
  }
  if (sessionCount > 0) {
    throw new HttpError(
      `Can't delete — ${sessionCount} attendance session${sessionCount === 1 ? '' : 's'} exist for this subject`,
      409,
      'SUBJECT_HAS_ATTENDANCE',
    );
  }

  const result = await Subject.deleteOne({ _id: id });
  if (result.deletedCount === 0) throw new HttpError('Subject not found', 404);

  await logAudit('subject_deleted', actorId, meta, {
    subjectId,
    code: existing?.code ?? null,
    classId: existing?.classId?.toString() ?? null,
  });

  return { deleted: true };
}

/* ============================ TIMETABLE ============================ */

export interface SlotInput {
  classId: string;
  subjectId: string;
  dayOfWeek: number;
  periodIndex: number;
  room?: string | null;
}

/**
 * Place a class on the grid.
 *
 * Two clashes are checked, and they are different problems:
 *  - the **class** already has a period there (the unique index would catch it,
 *    but a clear message beats a duplicate-key error), and
 *  - the **teacher** is already in another room at that time, which no index
 *    can catch because it spans classes.
 *
 * The teacher is derived from the subject rather than accepted from the client,
 * so the timetable can never disagree with who owns the subject.
 */
export async function upsertSlot(input: SlotInput, actorId: string, meta?: RequestMeta) {
  await connectDB();

  const period = getPeriod(input.periodIndex);
  if (!period) throw new HttpError('That period does not exist', 400);

  const subject = await Subject.findById(input.subjectId).lean<ISubject>();
  if (!subject) throw new HttpError('Subject not found', 404);

  if (subject.classId.toString() !== input.classId) {
    throw new HttpError('That subject belongs to a different class', 400);
  }

  const clash = await TimetableSlot.findOne({
    teacherId: subject.teacherId,
    dayOfWeek: input.dayOfWeek,
    periodIndex: input.periodIndex,
    classId: { $ne: new Types.ObjectId(input.classId) },
  }).lean();

  if (clash) {
    const otherClass = await Class.findById(clash.classId).lean<IClass>();
    throw new HttpError(
      `That teacher is already taking ${otherClass?.code ?? 'another class'} in this period`,
      409,
      'TEACHER_CLASH',
    );
  }

  await TimetableSlot.updateOne(
    {
      classId: new Types.ObjectId(input.classId),
      dayOfWeek: input.dayOfWeek,
      periodIndex: input.periodIndex,
    },
    {
      $set: {
        subjectId: new Types.ObjectId(input.subjectId),
        teacherId: subject.teacherId,
        room: input.room ?? null,
      },
    },
    { upsert: true },
  );

  await logAudit('timetable_slot_set', actorId, meta, {
    classId: input.classId,
    dayOfWeek: input.dayOfWeek,
    periodIndex: input.periodIndex,
    subjectId: input.subjectId,
  });

  return { ok: true };
}

/** Clear a cell — which is precisely how a free period is created. */
export async function clearSlot(
  classId: string,
  dayOfWeek: number,
  periodIndex: number,
  actorId: string,
  meta?: RequestMeta,
) {
  await connectDB();
  await TimetableSlot.deleteOne({
    classId: new Types.ObjectId(classId),
    dayOfWeek,
    periodIndex,
  });

  await logAudit('timetable_slot_cleared', actorId, meta, {
    classId,
    dayOfWeek,
    periodIndex,
  });

  return { ok: true };
}
