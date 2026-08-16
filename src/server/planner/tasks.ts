import { Types } from 'mongoose';
import { connectDB } from '@/server/db/mongoose';
import { Subject, Task, type ISubject, type ITask } from '@/server/db/models';

export interface TaskRow {
  id: string;
  title: string;
  kind: string;
  subjectCode: string | null;
  dueDate: string | null;
  estimatedMinutes: number;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'done';
}

/**
 * A student's tasks, shaped for the UI.
 *
 * Shared by the `/api/tasks` route and the planner page's server render, so the
 * list is identical whether it arrives in the initial HTML or from a later
 * fetch — one projection, no chance of the two drifting apart.
 */
export async function listStudentTasks(studentId: string): Promise<TaskRow[]> {
  await connectDB();

  const tasks = await Task.find({ studentId: new Types.ObjectId(studentId) })
    .sort({ status: 1, dueDate: 1 })
    .lean<ITask[]>();

  // A type-guard predicate rather than `.filter(Boolean)` — the latter yields
  // `(ObjectId | null)[]`, which Mongoose's `$in` typing rightly rejects.
  const subjectIds = tasks
    .map((t) => t.subjectId)
    .filter((id): id is Types.ObjectId => Boolean(id));

  const subjects = await Subject.find({ _id: { $in: subjectIds } }).lean<ISubject[]>();
  const byId = new Map(subjects.map((s) => [s._id.toString(), s]));

  return tasks.map((t) => ({
    id: t._id.toString(),
    title: t.title,
    kind: t.kind,
    subjectCode: t.subjectId
      ? (byId.get(t.subjectId.toString())?.code ?? null)
      : null,
    dueDate: t.dueDate?.toISOString() ?? null,
    estimatedMinutes: t.estimatedMinutes,
    priority: t.priority,
    status: t.status,
  }));
}
