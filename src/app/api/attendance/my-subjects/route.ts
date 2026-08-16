import { Types } from 'mongoose';
import { withAuth } from '@/server/auth/guard';
import { connectDB } from '@/server/db/mongoose';
import { Class, Subject, type IClass, type ISubject } from '@/server/db/models';
import { PERIOD_GRID } from '@/config/periods';
import { ok } from '@/server/http/response';

/**
 * GET /api/attendance/my-subjects — everything this teacher could open a session for.
 *
 * Backs the ad-hoc session form. The timetable is the *normal* route into
 * attendance, but it is not the only legitimate one: make-up classes, extra
 * revision sessions, a room change, or simply a demo on a Sunday all need a
 * session for a period that isn't on the grid today.
 *
 * `openSession` already enforces the real constraint — that the teacher owns the
 * subject — so this route only has to enumerate the options, not re-authorize.
 */
export const GET = withAuth(
  async (_req, _ctx, auth) => {
    await connectDB();

    const subjects = await Subject.find({
      teacherId: new Types.ObjectId(auth.id),
      isActive: true,
    }).lean<ISubject[]>();

    const classes = await Class.find({
      _id: { $in: subjects.map((s) => s.classId) },
    }).lean<IClass[]>();

    const classById = new Map(classes.map((c) => [c._id.toString(), c]));

    return ok(
      {
        subjects: subjects.map((s) => ({
          subjectId: s._id.toString(),
          subjectCode: s.code,
          subjectName: s.name,
          classId: s.classId.toString(),
          classCode: classById.get(s.classId.toString())?.code ?? '',
        })),
        periods: PERIOD_GRID.map((p) => ({
          index: p.index,
          label: p.label,
          start: p.start,
          end: p.end,
        })),
      },
      'Subjects retrieved',
    );
  },
  { permissions: ['attendance.session.create'] },
);
