import { z } from 'zod';
import { withAuth } from '@/server/auth/guard';
import { copySubjectToClass } from '@/server/admin/service';
import { getRequestMeta, parseBody } from '@/server/http/request';
import { created } from '@/server/http/response';

const CopySubjectSchema = z.object({
  sourceSubjectId: z.string().regex(/^[a-f0-9]{24}$/i, 'Pick a subject'),
  targetClassId: z.string().regex(/^[a-f0-9]{24}$/i, 'Pick a class'),
  teacherId: z.string().regex(/^[a-f0-9]{24}$/i, 'Pick a teacher'),
});

/**
 * POST /api/admin/subjects/copy — reuse a subject already taught elsewhere.
 *
 * Backs the "copy from another class" option in a class's Edit dialog. See
 * `copySubjectToClass` for why this is a clone rather than a reassignment: a
 * `Subject` document is scoped to one class, so "the same subject in another
 * section" has to be a second document, not the same one moved.
 */
export const POST = withAuth(
  async (req, _ctx, auth) => {
    const input = await parseBody(req, CopySubjectSchema);
    const result = await copySubjectToClass(input, auth.id, getRequestMeta(req));
    return created(result, 'Subject added to class');
  },
  { permissions: ['subject.manage'] },
);
