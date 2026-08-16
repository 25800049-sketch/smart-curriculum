/**
 * The navigation model.
 *
 * Every item declares the permission code it requires. `filterNav()` runs the
 * *same* wildcard matcher the API guard uses (`lib/permissions.ts`), so the
 * sidebar is a projection of the caller's actual authority rather than a
 * hand-maintained per-role list that can drift out of sync.
 *
 * Adding a page therefore means adding one row here — never editing a role
 * switch statement.
 */
import { hasAnyPermission } from '@/lib/permissions';
import type { RoleCode } from '@/lib/types';

export interface NavItem {
  label: string;
  href: string;
  /** Shown if the user holds ANY of these. Empty means always visible. */
  requires: string[];
  /**
   * Hide unless the user is enrolled in a class.
   *
   * A permission alone is not enough for these. An administrator holds `*`,
   * which the wildcard matcher correctly expands to include `planner.read` and
   * `attendance.mark` — but an admin has no class and no roll number, so those
   * pages would render an empty shell. The real precondition is enrolment, and
   * this states it rather than working around it by shrinking the admin grant.
   */
  requiresClass?: boolean;
  /**
   * Hide for these roles outright, regardless of permission.
   *
   * Covers the same problem as `requiresClass` from the other direction: an
   * admin holds `*`, so `attendance.session.read` and `timetable.read` both
   * pass — but "Sessions" (a teacher's own attendance-taking screen) and
   * "Timetable" (a student/teacher's own weekly schedule) have nothing to show
   * someone who teaches no subject and belongs to no class. `requiresClass`
   * can't express this because it isn't about class *enrolment* — an admin
   * viewing "Timetable" would fall into the teacher branch and query for
   * subjects they don't teach, not the student branch. This says directly:
   * these pages are personal-context, and an admin has no personal context
   * here. (Admin's own institution-wide equivalent is "Master timetable".)
   */
  excludeRoles?: RoleCode[];
  /** lucide-react icon name, resolved in the sidebar component. */
  icon: NavIcon;
  description?: string;
}

export type NavIcon =
  | 'layout-dashboard'
  | 'calendar-days'
  | 'notebook-pen'
  | 'scan-line'
  | 'radio'
  | 'chart-no-axes-column'
  | 'users'
  | 'library'
  | 'table-2'
  | 'scroll-text'
  | 'clipboard-list';

export interface NavSection {
  /** Uppercase mono label, in the register of a printed timetable header. */
  title: string;
  items: NavItem[];
}

export const NAV_SECTIONS: readonly NavSection[] = [
  {
    title: 'Today',
    items: [
      {
        label: 'Dashboard',
        href: '/dashboard',
        requires: [],
        icon: 'layout-dashboard',
      },
      {
        label: 'Timetable',
        href: '/timetable',
        requires: ['timetable.read'],
        excludeRoles: ['ADMIN'],
        icon: 'calendar-days',
      },
      {
        label: 'Planner',
        href: '/planner',
        requires: ['planner.read'],
        requiresClass: true,
        icon: 'notebook-pen',
        description: 'Free periods and what to do with them',
      },
      {
        label: 'Tests',
        href: '/tests',
        requires: ['test.manage', 'test.read'],
        excludeRoles: ['ADMIN'],
        icon: 'clipboard-list',
        description: 'Announce a test, or see what is coming up',
      },
    ],
  },
  {
    title: 'Attendance',
    items: [
      {
        label: 'Scan code',
        href: '/attendance/scan',
        requires: ['attendance.mark'],
        requiresClass: true,
        icon: 'scan-line',
        description: 'Mark yourself present',
      },
      {
        label: 'Sessions',
        href: '/attendance/sessions',
        requires: ['attendance.session.read', 'attendance.session.create'],
        excludeRoles: ['ADMIN'],
        icon: 'radio',
        description: 'Open a session and project its QR code',
      },
    ],
  },
  {
    title: 'Administration',
    items: [
      {
        label: 'People',
        href: '/admin/people',
        requires: ['user.create', 'user.update'],
        icon: 'users',
      },
      {
        label: 'Classes & subjects',
        href: '/admin/classes',
        requires: ['class.manage', 'subject.manage'],
        icon: 'library',
      },
      {
        label: 'Master timetable',
        href: '/admin/timetable',
        requires: ['timetable.manage'],
        icon: 'table-2',
      },
      {
        label: 'Activity log',
        href: '/admin/logs',
        requires: ['audit.read'],
        icon: 'scroll-text',
        description: 'Who did what, and when',
      },
    ],
  },
] as const;

/**
 * Drop items the user cannot reach, then drop sections left empty.
 *
 * Two independent gates: permission (may you do this?) and enrolment (is there
 * anything here for you?). Both must pass, because holding `*` does not give an
 * administrator a timetable to plan around.
 */
export function filterNav(
  permissions: readonly string[],
  options: { hasClass?: boolean; roleCode?: RoleCode } = {},
): NavSection[] {
  return NAV_SECTIONS.map((section) => ({
    title: section.title,
    items: section.items.filter((item) => {
      if (item.requiresClass && !options.hasClass) return false;
      if (options.roleCode && item.excludeRoles?.includes(options.roleCode)) return false;
      return item.requires.length === 0 || hasAnyPermission(permissions, item.requires);
    }),
  })).filter((section) => section.items.length > 0);
}

/**
 * Where a role lands after signing in.
 *
 * Everyone shares `/dashboard`; the page itself renders a different composition
 * per role rather than routing them to separate URLs. That keeps deep links and
 * the "next" redirect after a QR scan working the same way for all three roles.
 */
export const DEFAULT_LANDING = '/dashboard';
