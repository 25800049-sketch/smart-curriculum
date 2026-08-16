import { z } from 'zod';
import { withAuth } from '@/server/auth/guard';
import {
  createClass,
  createSubject,
  listClasses,
  listSubjects,
} from '@/server/admin/service';
import { getRequestMeta, parseBody } from '@/server/http/request';
import { created, ok } from '@/server/http/response';

const CreateClassSchema = z.object({
  kind: z.literal('class'),
  code: z.string().trim().min(2, 'Give the class a code').max(16),
  name: z.string().trim().min(2, 'Give the class a name').max(120),
  department: z.string().trim().min(2).max(80),
  academicYear: z.string().trim().min(4).max(16),
  semester: z.coerce.number().int().min(1).max(12),
});

const CreateSubjectSchema = z.object({
  kind: z.literal('subject'),
  code: z.string().trim().min(2, 'Give the subject a code').max(16),
  name: z.string().trim().min(2, 'Give the subject a name').max(120),
  credits: z.coerce.number().int().min(1).max(10).default(3),
  classId: z.string().regex(/^[a-f0-9]{24}$/i, 'Pick a class'),
  teacherId: z.string().regex(/^[a-f0-9]{24}$/i, 'Pick a teacher'),
});

/**
 * Classes and subjects share a route because they are always managed together —
 * a subject is meaningless without the class it belongs to, and the admin screen
 * shows both side by side. The `kind` discriminant keeps the two payloads
 * distinct and lets Zod pick the right schema.
 */
const BodySchema = z.discriminatedUnion('kind', [
  CreateClassSchema,
  CreateSubjectSchema,
]);

export const GET = withAuth(
  async () => {
    const [classes, subjects] = await Promise.all([listClasses(), listSubjects()]);
    return ok({ classes, subjects }, 'Retrieved');
  },
  { anyPermission: ['class.read', 'class.manage'] },
);

export const POST = withAuth(
  async (req, _ctx, auth) => {
    const input = await parseBody(req, BodySchema);
    const meta = getRequestMeta(req);

    // Passed straight through rather than destructured to drop `kind`: excess
    // property checks only apply to object literals, not variables, so the
    // narrowed union (which still carries `kind`) is assignable to each
    // service function's plain input type without it.
    if (input.kind === 'class') {
      return created(await createClass(input, auth.id, meta), `${input.code} created`);
    }
    return created(await createSubject(input, auth.id, meta), `${input.code} created`);
  },
  { anyPermission: ['class.manage', 'subject.manage'] },
);
