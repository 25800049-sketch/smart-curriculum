/**
 * Remove all institution data while preserving administrator accounts and the
 * role/permission configuration that lets those administrators sign in.
 *
 *   npm run cleanup
 */
import { loadEnvConfig } from '@next/env';
import mongoose from 'mongoose';

loadEnvConfig(process.cwd());

import {
  AttendanceRecord,
  AttendanceSession,
  AuthAuditLog,
  Class,
  PasswordToken,
  Session,
  Subject,
  Task,
  TestAnnouncement,
  TimetableSlot,
  Role,
  User,
} from '../src/server/db/models';

async function cleanup(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set — check .env.local');

  await mongoose.connect(uri, {
    dbName: process.env.MONGODB_DB || 'smart_curriculum',
  });
  console.log(`\n🧹 Cleaning database ${mongoose.connection.name}\n`);

  try {
    // Keep the ADMIN role plus its permission grants/catalogue: they are needed
    // for the retained administrators to authenticate and access the app.
    const adminRole = await Role.findOne({ roleCode: 'ADMIN' }).lean();
    if (!adminRole) {
      throw new Error(
        'No ADMIN role exists. Cleanup stopped so it cannot leave the database without an administrator.',
      );
    }

    const adminCount = await User.countDocuments({ roleId: adminRole._id });
    if (adminCount === 0) {
      throw new Error(
        'No administrator account exists. Cleanup stopped so it cannot remove the last way to sign in.',
      );
    }

    const results = await Promise.all([
      AttendanceRecord.deleteMany({}),
      AttendanceSession.deleteMany({}),
      TestAnnouncement.deleteMany({}),
      Task.deleteMany({}),
      TimetableSlot.deleteMany({}),
      Subject.deleteMany({}),
      Class.deleteMany({}),
      Session.deleteMany({}),
      PasswordToken.deleteMany({}),
      AuthAuditLog.deleteMany({}),
      User.deleteMany({ roleId: { $ne: adminRole._id } }),
    ]);

    const labels = [
      'attendance records',
      'attendance sessions',
      'test announcements',
      'tasks',
      'timetable slots',
      'subjects',
      'classes',
      'login sessions',
      'password tokens',
      'audit logs',
      'non-admin users',
    ];

    console.log('Deleted:');
    results.forEach((result, index) =>
      console.log(`  ${labels[index]}: ${result.deletedCount}`),
    );
    console.log(`\nKept: ${adminCount} administrator account(s), roles, permissions, and role grants.\n`);
  } finally {
    await mongoose.disconnect();
  }
}

cleanup()
  .then(() => console.log('✅ Cleanup complete.'))
  .catch((err) => {
    console.error('\n❌ Cleanup failed:', err);
    process.exitCode = 1;
  });
