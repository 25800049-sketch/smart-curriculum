import { Types } from 'mongoose';
import { connectDB } from '@/server/db/mongoose';
import { Permission, RolePermission } from '@/server/db/models';

// The matcher itself is isomorphic and lives in src/lib so client components can
// use the identical logic. Re-exported here for server-side convenience.
export {
  hasPermission,
  hasAllPermissions,
  hasAnyPermission,
} from '@/lib/permissions';

/**
 * Resolve a role's permission codes from Mongo.
 *
 * In pms-api this read Redis first and fell back to Mongo on a miss
 * (`strategies/jwt.strategy.ts:91-119`). With Redis removed, Mongo is the only
 * source — so we memoize per role for a short TTL in module scope instead.
 * Within a warm serverless instance repeated requests are free; across
 * instances the cache self-heals within `CACHE_TTL_MS`.
 */
const CACHE_TTL_MS = 30_000;
const permissionCache = new Map<string, { codes: string[]; expiresAt: number }>();

export async function loadRolePermissions(roleId: string): Promise<string[]> {
  const cached = permissionCache.get(roleId);
  if (cached && cached.expiresAt > Date.now()) return cached.codes;

  await connectDB();

  const grants = await RolePermission.find({
    roleId: new Types.ObjectId(roleId),
  })
    .select('permissionId')
    .lean();

  const permissionDocs = await Permission.find({
    _id: { $in: grants.map((g) => g.permissionId) },
  })
    .select('code')
    .lean();

  const codes = permissionDocs.map((p) => p.code);

  permissionCache.set(roleId, { codes, expiresAt: Date.now() + CACHE_TTL_MS });
  return codes;
}

/** Drop the memo — call after editing a role's grants so changes apply at once. */
export function invalidateRolePermissions(roleId?: string): void {
  if (roleId) permissionCache.delete(roleId);
  else permissionCache.clear();
}
