import { Types } from 'mongoose';
import { connectDB } from '@/server/db/mongoose';
import {
  Class,
  Subject,
  TestAnnouncement,
  User,
  type IClass,
  type ISubject,
  type ITestAnnouncement,
} from '@/server/db/models';
import { HttpError } from '@/server/http/response';
import { sendMail } from '@/server/mail/send';
import { testAnnouncedTemplate } from '@/server/mail/templates/test-announced';
import { logAudit, type RequestMeta } from '@/server/audit/log';

/**
 * A teacher announcing a test to their class — the request that fans out one
 * email per enrolled student. Ownership (does this teacher actually teach
 * this subject?) is enforced here, the same way `openSession` enforces it for
 * attendance sessions: the client's subject picker only ever offers subjects
 * the teacher owns, but the server re-checks rather than trusting that.
 */

export interface CreateTestInput {
  subjectId: string;
  title: string;
  description?: string | null;
  testDate: string;
  durationMinutes?: number | null;
  maxMarks?: number | null;
}

export interface CreateTestResult {
  id: string;
  studentCount: number;
  emailsSent: number;
}

export interface TestRow {
  id: string;
  title: string;
  description: string | null;
  testDate: string;
  durationMinutes: number | null;
  maxMarks: number | null;
  subjectCode: string;
  subjectName: string;
  classCode: string;
  teacherName: string;
  emailsSent: number;
  studentCount: number;
  createdAt: string;
}

export interface TeacherSubjectOption {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  classCode: string;
}

export async function createTest(
  input: CreateTestInput,
  teacherId: string,
  meta?: RequestMeta,
): Promise<CreateTestResult> {
  await connectDB();

  const subject = await Subject.findById(input.subjectId).lean<ISubject>();
  if (!subject) throw new HttpError('Subject not found', 404, 'NOT_FOUND');
  if (subject.teacherId.toString() !== teacherId) {
    throw new HttpError('You do not teach this subject', 403, 'FORBIDDEN');
  }

  const cls = await Class.findById(subject.classId).lean<IClass>();
  if (!cls) throw new HttpError('Class not found', 404, 'NOT_FOUND');

  const teacher = await User.findById(teacherId).select('firstName lastName').lean();
  const teacherName = teacher
    ? `${teacher.firstName} ${teacher.lastName}`.trim()
    : 'Your teacher';

  const students = await User.find({
    classId: subject.classId,
    isDeleted: false,
    isActive: true,
  })
    .select('firstName email')
    .lean();

  const testDate = new Date(input.testDate);
  if (Number.isNaN(testDate.getTime())) {
    throw new HttpError('Invalid test date', 400, 'VALIDATION_ERROR');
  }

  const test = await TestAnnouncement.create({
    classId: subject.classId,
    subjectId: subject._id,
    teacherId: new Types.ObjectId(teacherId),
    title: input.title,
    description: input.description ?? null,
    testDate,
    durationMinutes: input.durationMinutes ?? null,
    maxMarks: input.maxMarks ?? null,
  });

  const subjectLine = `New test — ${subject.code} ${input.title}`;

  const results = await Promise.allSettled(
    students.map((student) =>
      sendMail({
        to: student.email,
        subject: subjectLine,
        html: testAnnouncedTemplate({
          studentName: student.firstName,
          teacherName,
          subjectCode: subject.code,
          subjectName: subject.name,
          classCode: cls.code,
          title: input.title,
          description: input.description ?? null,
          testDate,
          durationMinutes: input.durationMinutes ?? null,
          maxMarks: input.maxMarks ?? null,
        }),
      }),
    ),
  );

  const emailsSent = results.filter(
    (r) => r.status === 'fulfilled' && r.value.sent,
  ).length;

  await TestAnnouncement.updateOne({ _id: test._id }, { emailsSent });

  await logAudit('test_created', teacherId, meta, {
    testId: test._id.toString(),
    subjectId: subject._id.toString(),
    classId: subject.classId.toString(),
    title: input.title,
    studentCount: students.length,
    emailsSent,
  });

  return { id: test._id.toString(), studentCount: students.length, emailsSent };
}

export async function listTestsForTeacher(
  teacherId: string,
  limit = 50,
): Promise<TestRow[]> {
  await connectDB();
  const tests = await TestAnnouncement.find({ teacherId: new Types.ObjectId(teacherId) })
    .sort({ testDate: -1 })
    .limit(limit)
    .lean<ITestAnnouncement[]>();
  return toRows(tests);
}

export async function listTestsForClass(classId: string, limit = 50): Promise<TestRow[]> {
  await connectDB();
  const tests = await TestAnnouncement.find({ classId: new Types.ObjectId(classId) })
    .sort({ testDate: -1 })
    .limit(limit)
    .lean<ITestAnnouncement[]>();
  return toRows(tests);
}

/** The subject picker for the "announce a test" form — subjects this teacher owns. */
export async function listTeacherSubjects(teacherId: string): Promise<TeacherSubjectOption[]> {
  await connectDB();

  const subjects = await Subject.find({
    teacherId: new Types.ObjectId(teacherId),
    isActive: true,
  }).lean<ISubject[]>();

  const classes = await Class.find({
    _id: { $in: subjects.map((s) => s.classId) },
  }).lean<IClass[]>();
  const classById = new Map(classes.map((c) => [c._id.toString(), c]));

  return subjects.map((s) => ({
    subjectId: s._id.toString(),
    subjectCode: s.code,
    subjectName: s.name,
    classCode: classById.get(s.classId.toString())?.code ?? '',
  }));
}

/** Joins tests against subject/class/teacher, and counts each class's current roster. */
async function toRows(tests: ITestAnnouncement[]): Promise<TestRow[]> {
  if (tests.length === 0) return [];

  const subjectIds = [...new Set(tests.map((t) => t.subjectId.toString()))];
  const classIds = [...new Set(tests.map((t) => t.classId.toString()))];
  const teacherIds = [...new Set(tests.map((t) => t.teacherId.toString()))];

  const [subjects, classes, teachers, studentCounts] = await Promise.all([
    Subject.find({ _id: { $in: subjectIds } }).lean<ISubject[]>(),
    Class.find({ _id: { $in: classIds } }).lean<IClass[]>(),
    User.find({ _id: { $in: teacherIds } }).select('firstName lastName').lean(),
    User.aggregate<{ _id: Types.ObjectId; count: number }>([
      {
        $match: {
          classId: { $in: classIds.map((id) => new Types.ObjectId(id)) },
          isDeleted: false,
          isActive: true,
        },
      },
      { $group: { _id: '$classId', count: { $sum: 1 } } },
    ]),
  ]);

  const subjectById = new Map(subjects.map((s) => [s._id.toString(), s]));
  const classById = new Map(classes.map((c) => [c._id.toString(), c]));
  const teacherById = new Map(teachers.map((t) => [t._id.toString(), t]));
  const countByClass = new Map(studentCounts.map((c) => [c._id.toString(), c.count]));

  return tests.map((t) => {
    const subject = subjectById.get(t.subjectId.toString());
    const cls = classById.get(t.classId.toString());
    const teacher = teacherById.get(t.teacherId.toString());
    return {
      id: t._id.toString(),
      title: t.title,
      description: t.description ?? null,
      testDate: t.testDate.toISOString(),
      durationMinutes: t.durationMinutes ?? null,
      maxMarks: t.maxMarks ?? null,
      subjectCode: subject?.code ?? '',
      subjectName: subject?.name ?? '',
      classCode: cls?.code ?? '',
      teacherName: teacher ? `${teacher.firstName} ${teacher.lastName}`.trim() : '',
      emailsSent: t.emailsSent,
      studentCount: countByClass.get(t.classId.toString()) ?? 0,
      createdAt: t.createdAt.toISOString(),
    };
  });
}
