import { z } from 'zod';
import { NextResponse } from 'next/server';
import { withAuth } from '@/server/auth/guard';
import { changePassword } from '@/server/auth/service';
import { clearAuthCookies } from '@/server/auth/cookies';
import { getRequestMeta, parseBody } from '@/server/http/request';

const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(1, 'New password is required'),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

/**
 * POST /api/auth/change-password
 *
 * Requires the current password even though the caller is already
 * authenticated: that turns a hijacked *session* into a dead end rather than a
 * full account takeover.
 *
 * All sessions are revoked afterwards — including this one — so we clear the
 * cookies and the client must sign in again.
 */
export const POST = withAuth(async (req, _ctx, auth) => {
  const { currentPassword, newPassword } = await parseBody(
    req,
    ChangePasswordSchema,
  );

  await changePassword(auth.id, currentPassword, newPassword, getRequestMeta(req));

  const res = NextResponse.json({
    success: true as const,
    message: 'Password changed. Please sign in again.',
    data: null,
  });
  clearAuthCookies(res);
  return res;
});
