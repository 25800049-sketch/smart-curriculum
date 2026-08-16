import { Schema, model, models, type Model, type Types } from 'mongoose';
import type { RoleCode } from '@/lib/types';

export type { RoleCode };

/* ============================== ROLE ============================== */

export interface IRole {
  _id: Types.ObjectId;
  roleName: string;
  roleCode: RoleCode;
  description?: string | null;
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const RoleSchema = new Schema<IRole>(
  {
    roleName: { type: String, required: true, trim: true },
    roleCode: { type: String, required: true, trim: true, unique: true },
    description: { type: String, trim: true, default: null },
    isSystem: { type: Boolean, default: true },
  },
  { collection: 'sca_roles', timestamps: true },
);

export const Role: Model<IRole> =
  (models.Role as Model<IRole>) ?? model<IRole>('Role', RoleSchema);

/* =========================== PERMISSION =========================== */

export interface IPermission {
  _id: Types.ObjectId;
  code: string; // e.g. "attendance.session.create"
  resource: string; // e.g. "attendance"
  action: string; // e.g. "session.create"
  description?: string | null;
  groupName?: string | null; // used to group the permission matrix in the UI
}

const PermissionSchema = new Schema<IPermission>(
  {
    code: { type: String, required: true, unique: true, trim: true },
    resource: { type: String, required: true, trim: true },
    action: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: null },
    groupName: { type: String, trim: true, default: null },
  },
  { collection: 'sca_permissions', timestamps: true },
);

PermissionSchema.index({ groupName: 1 });

export const Permission: Model<IPermission> =
  (models.Permission as Model<IPermission>) ??
  model<IPermission>('Permission', PermissionSchema);

/* ========================= ROLE_PERMISSION ========================= */

export interface IRolePermission {
  _id: Types.ObjectId;
  roleId: Types.ObjectId;
  permissionId: Types.ObjectId;
}

const RolePermissionSchema = new Schema<IRolePermission>(
  {
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    permissionId: {
      type: Schema.Types.ObjectId,
      ref: 'Permission',
      required: true,
    },
  },
  { collection: 'sca_role_permissions', timestamps: true },
);

// A permission is granted to a role at most once.
RolePermissionSchema.index({ roleId: 1, permissionId: 1 }, { unique: true });

export const RolePermission: Model<IRolePermission> =
  (models.RolePermission as Model<IRolePermission>) ??
  model<IRolePermission>('RolePermission', RolePermissionSchema);

/* ============================== USER ============================== */

export interface IUser {
  _id: Types.ObjectId;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string | null;
  profileImageUrl?: string | null;

  roleId: Types.ObjectId;

  // --- Student-only ---
  rollNumber?: string | null;
  classId?: Types.ObjectId | null;

  // --- Teacher-only ---
  department?: string | null;

  isActive: boolean;
  isDeleted: boolean;

  // --- Login hardening (ported from pms-api) ---
  failedLoginAttempts: number;
  accountLockedUntil?: Date | null;
  lastLoginAt?: Date | null;
  lastLoginIp?: string | null;
  passwordChangedAt?: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    passwordHash: { type: String, required: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, default: '', trim: true },
    phoneNumber: { type: String, default: null, trim: true },
    profileImageUrl: { type: String, default: null },

    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },

    rollNumber: { type: String, default: null, trim: true },
    classId: { type: Schema.Types.ObjectId, ref: 'Class', default: null },

    department: { type: String, default: null, trim: true },

    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },

    failedLoginAttempts: { type: Number, default: 0 },
    accountLockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    lastLoginIp: { type: String, default: null },
    passwordChangedAt: { type: Date, default: null },
  },
  { collection: 'sca_users', timestamps: true },
);

UserSchema.index({ roleId: 1, isDeleted: 1 });
UserSchema.index({ classId: 1, isDeleted: 1 });
/**
 * Only students carry a roll number. `sparse: true` would NOT work here: it
 * skips documents where the field is *absent*, but this schema defaults
 * `rollNumber` to `null`, and an explicit null is a value — so every teacher
 * would collide with every other teacher on `null`.
 *
 * A partial index states the intent exactly: uniqueness applies only to the
 * documents that actually have a roll number.
 */
UserSchema.index(
  { rollNumber: 1 },
  { unique: true, partialFilterExpression: { rollNumber: { $type: 'string' } } },
);

export const User: Model<IUser> =
  (models.User as Model<IUser>) ?? model<IUser>('User', UserSchema);

/* ============================ SESSION ============================ */

/**
 * One row per issued refresh token. We store only the SHA-256 hash, so a
 * database leak cannot be replayed as a login.
 *
 * Ported from pms-api `src/auth/schemas/session.schema.ts`, minus the
 * organization tenancy field (single-institution app).
 */
export type RevokeReason =
  | 'user_logout'
  | 'token_rotated'
  | 'password_changed'
  | 'logout_all'
  | 'session_limit_exceeded';

export interface ISession {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  refreshTokenHash: string;
  expiresAt: Date;
  revokedAt?: Date | null;
  revokeReason?: RevokeReason | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const SessionSchema = new Schema<ISession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    refreshTokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    revokeReason: { type: String, default: null },
    ipAddress: { type: String, default: null },
    userAgent: { type: String, default: null },
  },
  { collection: 'sca_sessions', timestamps: true },
);

SessionSchema.index({ userId: 1, revokedAt: 1 });
// TTL: Mongo sweeps rows 30 days past expiry. The lag is deliberate — revoked
// sessions stay readable for a while so the audit trail isn't erased instantly.
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

export const Session: Model<ISession> =
  (models.Session as Model<ISession>) ??
  model<ISession>('Session', SessionSchema);

/* ========================= PASSWORD TOKEN ========================= */

export type PasswordTokenType = 'set_password' | 'reset_password';

export interface IPasswordToken {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  tokenHash: string;
  type: PasswordTokenType;
  expiresAt: Date;
  usedAt?: Date | null;
  createdAt: Date;
}

const PasswordTokenSchema = new Schema<IPasswordToken>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true, index: true },
    type: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { collection: 'sca_password_tokens', timestamps: true },
);

PasswordTokenSchema.index({ userId: 1, usedAt: 1 });

export const PasswordToken: Model<IPasswordToken> =
  (models.PasswordToken as Model<IPasswordToken>) ??
  model<IPasswordToken>('PasswordToken', PasswordTokenSchema);

/* ========================= AUTH AUDIT LOG ========================= */

/**
 * Every event that can appear in `sca_auth_audit_logs` — auth events and
 * administrative actions both, since they share one collection. See
 * `server/audit/log.ts`, which is where new event types should be added; this
 * union lives here only because Mongoose needs it for `IAuthAuditLog`.
 */
export type AuthAuditEvent =
  // Auth
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'logout_all'
  | 'token_refreshed'
  | 'forgot_password'
  | 'password_reset'
  | 'password_changed'
  | 'set_password'
  // Administration
  | 'person_created'
  | 'person_updated'
  | 'person_activated'
  | 'person_deactivated'
  | 'class_created'
  | 'class_deleted'
  | 'subject_created'
  | 'subject_copied'
  | 'subject_deleted'
  | 'timetable_slot_set'
  | 'timetable_slot_cleared'
  | 'test_created';

export interface IAuthAuditLog {
  _id: Types.ObjectId;
  userId?: Types.ObjectId | null;
  event: AuthAuditEvent;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: Date;
}

const AuthAuditLogSchema = new Schema<IAuthAuditLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    event: { type: String, required: true },
    ipAddress: { type: String, default: null },
    userAgent: { type: String, default: null },
    metadata: { type: Schema.Types.Mixed, default: null },
  },
  { collection: 'sca_auth_audit_logs', timestamps: true },
);

AuthAuditLogSchema.index({ userId: 1, createdAt: -1 });
AuthAuditLogSchema.index({ event: 1, createdAt: -1 });

export const AuthAuditLog: Model<IAuthAuditLog> =
  (models.AuthAuditLog as Model<IAuthAuditLog>) ??
  model<IAuthAuditLog>('AuthAuditLog', AuthAuditLogSchema);
