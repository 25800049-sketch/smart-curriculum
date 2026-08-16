/**
 * Wildcard permission matching (AWS IAM style).
 *
 * Ported verbatim from pms-api `src/auth/guards/permissions.guard.ts:20-36`.
 *
 * This file is deliberately dependency-free and isomorphic: the **same**
 * function decides whether an API route returns 403 and whether a sidebar link
 * renders. One implementation means the menu can never offer something the
 * backend would reject.
 *
 * Required: "attendance.session.create"
 * Checks (in order):
 *   1. "attendance.session.create"  → exact match
 *   2. "attendance.session.*"       → resource wildcard
 *   3. "attendance.*"               → parent wildcard
 *   4. "*"                          → superadmin
 */
export function hasPermission(
  userPermissions: readonly string[],
  required: string,
): boolean {
  // 1. Direct match
  if (userPermissions.includes(required)) return true;

  // 2. Progressively shorter parent wildcards
  const parts = required.split('.');
  for (let i = parts.length - 1; i >= 1; i--) {
    const wildcard = parts.slice(0, i).join('.') + '.*';
    if (userPermissions.includes(wildcard)) return true;
  }

  // 3. Global superadmin wildcard
  return userPermissions.includes('*');
}

/** True only if every required permission is satisfied. */
export function hasAllPermissions(
  userPermissions: readonly string[],
  required: readonly string[],
): boolean {
  return required.every((p) => hasPermission(userPermissions, p));
}

/** True if at least one of the required permissions is satisfied. */
export function hasAnyPermission(
  userPermissions: readonly string[],
  required: readonly string[],
): boolean {
  return required.some((p) => hasPermission(userPermissions, p));
}
