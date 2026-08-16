import { z } from 'zod';
import { Types } from 'mongoose';
import { withAuth } from '@/server/auth/guard';
import { connectDB } from '@/server/db/mongoose';
import { Task } from '@/server/db/models';
import { listStudentTasks } from '@/server/planner/tasks';
import { parseBody } from '@/server/http/request';
import { created, ok } from '@/server/http/response';

const CreateTaskSchema = z.object({
  title: z.string().trim().min(1, 'Give the task a title').max(160),
  description: z.string().trim().max(1000).optional(),
  subjectId: z.string().regex(/^[a-f0-9]{24}$/i).nullable().optional(),
  kind: z
    .enum(['assignment', 'revision', 'reading', 'project', 'exam-prep'])
    .default('revision'),
  dueDate: z.string().datetime().nullable().optional(),
  estimatedMinutes: z.coerce.number().int().min(5).max(480).default(30),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
});

/**
 * GET /api/tasks — the student's own tasks.
 *
 * Shares `listStudentTasks` with the planner page's server render, so the shape
 * is identical whether the list arrives in the first HTML or from a later fetch.
 */
export const GET = withAuth(
  async (_req, _ctx, auth) => ok(await listStudentTasks(auth.id), 'Tasks retrieved'),
  { permissions: ['task.read'] },
);

/** POST /api/tasks — always owned by the caller, never by an id in the body. */
export const POST = withAuth(
  async (req, _ctx, auth) => {
    const input = await parseBody(req, CreateTaskSchema);
    await connectDB();

    const task = await Task.create({
      ...input,
      // studentId comes from the session, so a crafted body cannot file a task
      // into someone else's planner.
      studentId: new Types.ObjectId(auth.id),
      subjectId: input.subjectId ? new Types.ObjectId(input.subjectId) : null,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      status: 'open',
    });

    return created({ id: task._id.toString() }, 'Task added');
  },
  { permissions: ['task.create'] },
);
