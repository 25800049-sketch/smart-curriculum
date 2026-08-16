import { z } from 'zod';
import { withPublic } from '@/server/auth/guard';
import { validatePasswordToken } from '@/server/auth/service';
import { parseQuery } from '@/server/http/request';
import { ok } from '@/server/http/response';

const QuerySchema = z.object({
  token: z.string().min(1, 'Token is required'),
});

/**
 * GET /api/auth/validate-token?token=… — check a reset link before rendering the
 * password form, so an expired link shows a clear message instead of failing
 * only after the user has typed a new password twice.
 */
export const GET = withPublic(async (req) => {
  const { token } = parseQuery(req, QuerySchema);
  const info = await validatePasswordToken(token);
  return ok(info, 'Token is valid');
});
