import { z } from 'zod';
import { Types } from 'mongoose';
import { withAuth } from '@/server/auth/guard';
import { connectDB } from '@/server/db/mongoose';
import { Task } from '@/server/db/models';
import { parseBody } from '@/server/http/request';
import { notFound, ok } from '@/server/http/response';

const UpdateTaskSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  status: z.enum(['open', 'done']).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  estimatedMinutes: z.coerce.number().int().min(5).max(480).optional(),
  dueDate: z.string().datetime().nullable().optional(),
});

/**
 * PATCH /api/tasks/:id
 *
 * The filter carries `studentId` alongside `_id`, so a task belonging to
 * someone else simply does not match — the request 404s rather than needing a
 * separate ownership check that a later refactor could drop.
 */
export const PATCH = withAuth<{ params: Promise<{ id: string }> }>(
  async (req, ctx, auth) => {
    const { id } = await ctx.params;
    const input = await parseBody(req, UpdateTaskSchema);
    await connectDB();

    const update: Record<string, unknown> = { ...input };
    if (input.dueDate !== undefined) {
      update.dueDate = input.dueDate ? new Date(input.dueDate) : null;
    }
    if (input.status) {
      update.completedAt = input.status === 'done' ? new Date() : null;
    }

    const result = await Task.updateOne(
      { _id: new Types.ObjectId(id), studentId: new Types.ObjectId(auth.id) },
      { $set: update },
    );

    if (result.matchedCount === 0) return notFound('Task not found');
    return ok(null, input.status === 'done' ? 'Marked done' : 'Task updated');
  },
  { permissions: ['task.update'] },
);

/** DELETE /api/tasks/:id */
export const DELETE = withAuth<{ params: Promise<{ id: string }> }>(
  async (_req, ctx, auth) => {
    const { id } = await ctx.params;
    await connectDB();

    const result = await Task.deleteOne({
      _id: new Types.ObjectId(id),
      studentId: new Types.ObjectId(auth.id),
    });

    if (result.deletedCount === 0) return notFound('Task not found');
    return ok(null, 'Task deleted');
  },
  { permissions: ['task.delete'] },
);
