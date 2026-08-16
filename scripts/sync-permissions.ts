/**
 * Sync `PERMISSION_CATALOG` / `ROLE_GRANTS` into the database.
 *
 *   npm run sync-permissions
 *
 * The seed script (`scripts/seed.ts`) writes roles/permissions/grants once,
 * at demo-data creation time — but authorization is DB-backed
 * (`loadRolePermissions` in `src/server/auth/permissions.ts` reads
 * `sca_role_permissions`, not the config file directly), so a permission code
 * added to `src/config/permissions.ts` after the initial seed does nothing
 * until it's also written to Mongo. Re-running `seed` would fix that, but it
 * is destructive — it drops every `sca_*` collection, including real
 * attendance history and audit logs accumulated since. This script instead
 * inserts only what's missing: new `Permission` docs and new `RolePermission`
 * grant rows, leaving everything else untouched. Safe to run any number of
 * times.
 */
import { loadEnvConfig } from '@next/env';
import mongoose from 'mongoose';

loadEnvConfig(process.cwd());

import { Permission, Role, RolePermission } from '../src/server/db/models';
import { PERMISSION_CATALOG, ROLE_GRANTS } from '../src/config/permissions';
import type { RoleCode } from '../src/lib/types';

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set — check .env.local');

  await mongoose.connect(uri, { dbName: process.env.MONGODB_DB || 'smart_curriculum' });
  console.log('Connected', mongoose.connection.name);

  const existingPermissions = await Permission.find().lean();
  const existingCodes = new Set(existingPermissions.map((p) => p.code));

  const missingPermissions = PERMISSION_CATALOG.filter((p) => !existingCodes.has(p.code));
  if (missingPermissions.length) {
    await Permission.insertMany(missingPermissions.map((p) => ({ ...p })));
    console.log('Inserted permissions:', missingPermissions.map((p) => p.code).join(', '));
  } else {
    console.log('No new permissions to insert');
  }

  const [roles, permissions, existingGrants] = await Promise.all([
    Role.find().lean(),
    Permission.find().lean(),
    RolePermission.find().lean(),
  ]);

  const roleByCode = new Map(roles.map((r) => [r.roleCode, r]));
  const permissionByCode = new Map(permissions.map((p) => [p.code, p]));
  const grantKey = (roleId: string, permissionId: string) => `${roleId}:${permissionId}`;
  const existingGrantKeys = new Set(
    existingGrants.map((g) => grantKey(g.roleId.toString(), g.permissionId.toString())),
  );

  const newGrants: { roleId: mongoose.Types.ObjectId; permissionId: mongoose.Types.ObjectId }[] = [];
  for (const [roleCode, codes] of Object.entries(ROLE_GRANTS)) {
    const role = roleByCode.get(roleCode as RoleCode);
    if (!role) continue;
    for (const code of codes) {
      const permission = permissionByCode.get(code);
      if (!permission) throw new Error(`Unknown permission in grants: ${code}`);
      const key = grantKey(role._id.toString(), permission._id.toString());
      if (!existingGrantKeys.has(key)) {
        newGrants.push({ roleId: role._id, permissionId: permission._id });
        existingGrantKeys.add(key);
      }
    }
  }

  if (newGrants.length) {
    await RolePermission.insertMany(newGrants);
    console.log('Inserted role grants:', newGrants.length);
  } else {
    console.log('No new role grants to insert');
  }

  await mongoose.disconnect();
  console.log('Done — restart the dev server (or wait 30s) for the permission cache to pick this up.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
