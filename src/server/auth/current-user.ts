import { redirect } from 'next/navigation';
import { cache } from 'react';
import { resolveAuthFromCookies } from './guard';
import { getMe } from './service';
import { hasAllPermissions, hasAnyPermission } from '@/lib/permissions';
import type { CurrentUser } from '@/lib/types';

/**
 * Server-component authentication helpers.
 *
 * Wrapped in React's `cache()` so that a layout and the three components nested
 * inside it each calling `requireUser()` produce **one** database round trip per
 * request, not four. This is the per-request memo that replaces the Redis lookup
 * pms-api used to do.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const auth = await resolveAuthFromCookies();
  if (!auth) return null;

  try {
    return await getMe(auth.id);
  } catch {
    // The token verified but the account is gone or deactivated.
    return null;
  }
});

/**
 * Require a signed-in user, or bounce to login preserving the destination.
 *
 * This — not `proxy.ts` — is the real gate. The proxy only reads a marker
 * cookie; here the session is validated against the database.
 */
export async function requireUser(returnTo?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : '/login');
  }
  return user;
}

/**
 * Require specific permissions in a server component.
 *
 * Sends an unauthorized user to `/dashboard` rather than showing a 403 page:
 * every role has a working dashboard, so redirecting lands them somewhere
 * useful instead of a dead end. The API still returns a real 403 — this is a
 * navigation nicety, not the security boundary.
 */
export async function requirePermissions(
  required: string[],
  mode: 'all' | 'any' = 'all',
): Promise<CurrentUser> {
  const user = await requireUser();

  const allowed =
    mode === 'all'
      ? hasAllPermissions(user.permissions, required)
      : hasAnyPermission(user.permissions, required);

  if (!allowed) redirect('/dashboard');
  return user;
}
