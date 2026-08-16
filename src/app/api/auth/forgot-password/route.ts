import { z } from 'zod';
import { withPublic } from '@/server/auth/guard';
import { forgotPassword } from '@/server/auth/service';
import { getRequestMeta, parseBody } from '@/server/http/request';
import { enforceRateLimit } from '@/server/http/rate-limit';
import { ok } from '@/server/http/response';

const ForgotPasswordSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email'),
});

/**
 * POST /api/auth/forgot-password
 *
 * Always returns the same generic message whether or not the address exists —
 * otherwise this becomes a free account-enumeration oracle. Outside production
 * the response also carries `devResetLink`, since the prototype has no SMTP
 * server to deliver the real email.
 */
export const POST = withPublic(async (req) => {
  const meta = getRequestMeta(req);

  enforceRateLimit(`forgot:${meta.ipAddress ?? 'unknown'}`, {
    limit: 3,
    windowMs: 60_000,
  });

  const { email } = await parseBody(req, ForgotPasswordSchema);
  const result = await forgotPassword(email, meta);

  return ok(result, result.message);
});
