/**
 * Isomorphic domain types — safe to import from client components.
 *
 * Anything that would drag Mongoose into a browser bundle lives in
 * `src/server/db/models` instead; these are the plain shapes that cross the
 * network boundary as JSON.
 */

export type RoleCode = 'ADMIN' | 'TEACHER' | 'STUDENT';

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused';
export type AttendanceMethod = 'qr' | 'manual';
export type AttendanceSessionStatus = 'open' | 'closed';

export type TaskStatus = 'open' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskKind =
  | 'assignment'
  | 'revision'
  | 'reading'
  | 'project'
  | 'exam-prep';

/** The authenticated principal, as returned by `/api/auth/my-profile`. */
export interface CurrentUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string;
  image: string | null;
  roleId: string;
  roleCode: RoleCode;
  roleName: string;
  classId: string | null;
  className: string | null;
  rollNumber: string | null;
  department: string | null;
  permissions: string[];
}

/** Uniform envelope returned by every API route. */
export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
}

export interface ApiError {
  success: false;
  message: string;
  code?: string;
  details?: unknown;
}

export type ApiResult<T> = ApiSuccess<T> | ApiError;
