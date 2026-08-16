import bcrypt from 'bcryptjs';

/**
 * We use `bcryptjs` (pure JS) rather than the native `bcrypt` binding: Vercel's
 * build image and the local dev machine can differ in glibc/Node ABI, and a
 * native module that compiles here but not there is a deploy-day surprise. The
 * cost is throughput we do not need — logins are rare compared to page loads.
 */
const SALT_ROUNDS = 10;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Password policy, enforced anywhere a password is set or changed.
 * Returns null when valid, or a human-readable reason when not.
 */
export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters long';
  if (password.length > 128) return 'Password must be at most 128 characters long';
  if (!/[a-z]/.test(password)) return 'Password must contain a lowercase letter';
  if (!/[A-Z]/.test(password)) return 'Password must contain an uppercase letter';
  if (!/[0-9]/.test(password)) return 'Password must contain a number';
  return null;
}
