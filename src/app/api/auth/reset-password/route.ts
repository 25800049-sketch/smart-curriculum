import { z } from 'zod';
import { withPublic } from '@/server/auth/guard';
import { resetPassword } from '@/server/auth/service';
import { getRequestMeta, parseBody } from '@/server/http/request';
import { enforceRateLimit } from '@/server/http/rate-limit';
import { ok } from '@/server/http/response';

const ResetPasswordSchema = z
  .object({
    token: z.string().min(1, 'Token is required'),
    newPassword: z.string().min(1, 'New password is required'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

/**
 * POST /api/auth/reset-password
 *
 * On success every existing session is revoked (`password_changed`) — whoever
 * completed the recovery owns the account now, so any session an attacker still
 * holds dies with it.
 */
export const POST = withPublic(async (req) => {
  const meta = getRequestMeta(req);

  enforceRateLimit(`reset:${meta.ipAddress ?? 'unknown'}`, {
    limit: 10,
    windowMs: 60_000,
  });

  const { token, newPassword } = await parseBody(req, ResetPasswordSchema);
  await resetPassword(token, newPassword, meta);

  return ok(null, 'Password reset. You can now sign in.');
});
