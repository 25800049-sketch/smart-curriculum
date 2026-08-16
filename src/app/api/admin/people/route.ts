import { z } from 'zod';
import { withAuth } from '@/server/auth/guard';
import { createPerson, listPeople, setPersonActive, updatePerson } from '@/server/admin/service';
import { getRequestMeta, parseBody, parseQuery } from '@/server/http/request';
import { created, ok } from '@/server/http/response';

const ListQuerySchema = z.object({
  roleCode: z.enum(['ADMIN', 'TEACHER', 'STUDENT']).optional(),
  search: z.string().trim().max(80).optional(),
});

const CreatePersonSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(60),
  lastName: z.string().trim().max(60).default(''),
  email: z.string().trim().email('Enter a valid email'),
  roleCode: z.enum(['ADMIN', 'TEACHER', 'STUDENT']),
  classId: z.string().regex(/^[a-f0-9]{24}$/i).nullable().optional(),
  department: z.string().trim().max(80).nullable().optional(),
});

const ToggleSchema = z.object({
  userId: z.string().regex(/^[a-f0-9]{24}$/i),
  isActive: z.boolean(),
});

const UpdatePersonSchema = z.object({
  userId: z.string().regex(/^[a-f0-9]{24}$/i),
  firstName: z.string().trim().min(1, 'First name is required').max(60),
  lastName: z.string().trim().max(60).default(''),
  email: z.string().trim().email('Enter a valid email'),
  classId: z.string().regex(/^[a-f0-9]{24}$/i).nullable().optional(),
});

export const GET = withAuth(
  async (req) => {
    const filter = parseQuery(req, ListQuerySchema);
    return ok(await listPeople(filter), 'People retrieved');
  },
  { permissions: ['user.read'] },
);

export const POST = withAuth(
  async (req, _ctx, auth) => {
    const input = await parseBody(req, CreatePersonSchema);
    const result = await createPerson(input, auth.id, getRequestMeta(req));
    return created(
      result,
      result.emailSent
        ? `${input.firstName} added — invite email sent`
        : `${input.firstName} added — email not sent (see link below)`,
    );
  },
  { permissions: ['user.create'] },
);

/** PATCH — activate or deactivate. Never a hard delete; see `setPersonActive`. */
export const PATCH = withAuth(
  async (req, _ctx, auth) => {
    const input = await parseBody(req, z.union([ToggleSchema, UpdatePersonSchema]));
    if ('isActive' in input) {
      await setPersonActive(input.userId, input.isActive, auth.id, getRequestMeta(req));
      return ok(null, input.isActive ? 'Account reactivated' : 'Account deactivated');
    }
    await updatePerson(input, auth.id, getRequestMeta(req));
    return ok(null, 'Profile updated');
  },
  { permissions: ['user.update'] },
);
