import type { RoleCode } from '@/lib/types';

/**
 * The full permission catalog, seeded into `sca_permissions`.
 *
 * Codes are dot-delimited `resource.action` strings so the wildcard matcher in
 * `lib/permissions.ts` can grant whole subtrees: holding `task.*` satisfies
 * `task.create`, `task.update`, and anything added under `task.` later.
 */
export interface PermissionDefinition {
  code: string;
  resource: string;
  action: string;
  groupName: string;
  description: string;
}

export const PERMISSION_CATALOG: readonly PermissionDefinition[] = [
  // ---- System ----
  {
    code: '*',
    resource: '*',
    action: '*',
    groupName: 'System',
    description: 'Full access to everything (superadmin)',
  },

  // ---- Attendance ----
  {
    code: 'attendance.mark',
    resource: 'attendance',
    action: 'mark',
    groupName: 'Attendance',
    description: 'Mark own attendance by scanning a QR code',
  },
  {
    code: 'attendance.self.read',
    resource: 'attendance',
    action: 'self.read',
    groupName: 'Attendance',
    description: 'View own attendance history and percentage',
  },
  {
    code: 'attendance.session.create',
    resource: 'attendance',
    action: 'session.create',
    groupName: 'Attendance',
    description: 'Open a live attendance session and generate its QR code',
  },
  {
    code: 'attendance.session.read',
    resource: 'attendance',
    action: 'session.read',
    groupName: 'Attendance',
    description: 'View attendance sessions and their live rosters',
  },
  {
    code: 'attendance.session.close',
    resource: 'attendance',
    action: 'session.close',
    groupName: 'Attendance',
    description: 'Close an attendance session and finalize absentees',
  },
  {
    code: 'attendance.record.override',
    resource: 'attendance',
    action: 'record.override',
    groupName: 'Attendance',
    description: 'Manually set a student’s attendance status',
  },
  {
    code: 'attendance.report.read',
    resource: 'attendance',
    action: 'report.read',
    groupName: 'Attendance',
    description: 'View and export attendance reports',
  },

  // ---- Timetable ----
  {
    code: 'timetable.read',
    resource: 'timetable',
    action: 'read',
    groupName: 'Timetable',
    description: 'View the daily and weekly timetable',
  },
  {
    code: 'timetable.manage',
    resource: 'timetable',
    action: 'manage',
    groupName: 'Timetable',
    description: 'Create, edit, and delete timetable slots',
  },

  // ---- Planner ----
  {
    code: 'planner.read',
    resource: 'planner',
    action: 'read',
    groupName: 'Planner',
    description: 'View the personalized daily planner and free-period suggestions',
  },
  {
    code: 'task.read',
    resource: 'task',
    action: 'read',
    groupName: 'Planner',
    description: 'View own study tasks',
  },
  {
    code: 'task.create',
    resource: 'task',
    action: 'create',
    groupName: 'Planner',
    description: 'Add a study task',
  },
  {
    code: 'task.update',
    resource: 'task',
    action: 'update',
    groupName: 'Planner',
    description: 'Edit or complete a study task',
  },
  {
    code: 'task.delete',
    resource: 'task',
    action: 'delete',
    groupName: 'Planner',
    description: 'Delete a study task',
  },

  // ---- Analytics ----
  {
    code: 'analytics.self',
    resource: 'analytics',
    action: 'self',
    groupName: 'Analytics',
    description: 'View own attendance analytics',
  },
  {
    code: 'analytics.class',
    resource: 'analytics',
    action: 'class',
    groupName: 'Analytics',
    description: 'View analytics for classes you teach',
  },
  {
    code: 'analytics.institution',
    resource: 'analytics',
    action: 'institution',
    groupName: 'Analytics',
    description: 'View institution-wide analytics across all classes',
  },

  // ---- Administration ----
  {
    code: 'user.read',
    resource: 'user',
    action: 'read',
    groupName: 'Administration',
    description: 'View user accounts',
  },
  {
    code: 'user.create',
    resource: 'user',
    action: 'create',
    groupName: 'Administration',
    description: 'Create user accounts',
  },
  {
    code: 'user.update',
    resource: 'user',
    action: 'update',
    groupName: 'Administration',
    description: 'Edit user accounts',
  },
  {
    code: 'user.delete',
    resource: 'user',
    action: 'delete',
    groupName: 'Administration',
    description: 'Deactivate user accounts',
  },
  {
    code: 'class.read',
    resource: 'class',
    action: 'read',
    groupName: 'Administration',
    description: 'View classes',
  },
  {
    code: 'class.manage',
    resource: 'class',
    action: 'manage',
    groupName: 'Administration',
    description: 'Create, edit, and delete classes',
  },
  {
    code: 'subject.read',
    resource: 'subject',
    action: 'read',
    groupName: 'Administration',
    description: 'View subjects',
  },
  {
    code: 'subject.manage',
    resource: 'subject',
    action: 'manage',
    groupName: 'Administration',
    description: 'Create, edit, and delete subjects',
  },
  {
    code: 'audit.read',
    resource: 'audit',
    action: 'read',
    groupName: 'Administration',
    description: 'View the activity log',
  },

  // ---- Tests ----
  {
    code: 'test.manage',
    resource: 'test',
    action: 'manage',
    groupName: 'Tests',
    description: 'Announce a test to a class',
  },
  {
    code: 'test.read',
    resource: 'test',
    action: 'read',
    groupName: 'Tests',
    description: 'View announced tests',
  },
] as const;

/**
 * Role → granted permission codes.
 *
 * ADMIN holds the single `*` wildcard rather than an enumerated list, so any
 * permission added to the catalog later is automatically covered.
 *
 * TEACHER is deliberately enumerated instead of using `attendance.*`, because
 * that wildcard would also grant `attendance.mark` — the student-side action of
 * marking one's own attendance, which a teacher should never hold.
 */
export const ROLE_GRANTS: Record<RoleCode, readonly string[]> = {
  ADMIN: ['*'],

  TEACHER: [
    'attendance.session.create',
    'attendance.session.read',
    'attendance.session.close',
    'attendance.record.override',
    'attendance.report.read',
    'timetable.read',
    'analytics.class',
    'class.read',
    'subject.read',
    'user.read',
    'test.manage',
    'test.read',
  ],

  STUDENT: [
    'attendance.mark',
    'attendance.self.read',
    'timetable.read',
    'planner.read',
    'task.read',
    'task.create',
    'task.update',
    'task.delete',
    'analytics.self',
    'test.read',
  ],
};

export const ROLE_DEFINITIONS: readonly {
  roleCode: RoleCode;
  roleName: string;
  description: string;
}[] = [
  {
    roleCode: 'ADMIN',
    roleName: 'Administrator',
    description: 'Manages users, classes, subjects, and the master timetable',
  },
  {
    roleCode: 'TEACHER',
    roleName: 'Teacher',
    description: 'Runs attendance sessions and reviews class performance',
  },
  {
    roleCode: 'STUDENT',
    roleName: 'Student',
    description: 'Marks attendance, follows the timetable, and plans free periods',
  },
] as const;
