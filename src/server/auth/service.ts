import { Types } from 'mongoose';
import crypto from 'crypto';
import { connectDB } from '@/server/db/mongoose';
import {
  User,
  Role,
  Class,
  PasswordToken,
  type IUser,
  type IRole,
  type IClass,
} from '@/server/db/models';
import { verifyPassword, hashPassword, validatePasswordStrength } from './password';
import { sendMail } from '@/server/mail/send';
import { resetPasswordTemplate } from '@/server/mail/templates/reset-password';
import { logAudit, type RequestMeta } from '@/server/audit/log';
import {
  signAccessToken,
  generateRefreshToken,
  hashToken,
  accessTokenExpirySeconds,
  refreshTokenExpirySeconds,
} from './tokens';
import {
  createSession,
  findActiveByRefreshTokenHash,
  revokeById,
  revokeAllByUserId,
  enforceSessionLimit,
} from './session';
import { loadRolePermissions } from './permissions';
import { HttpError } from '@/server/http/response';
import type { CurrentUser, RoleCode } from '@/lib/types';

const LOCK_AFTER_ATTEMPTS = parseInt(process.env.ACCOUNT_LOCK_ATTEMPTS || '10', 10);
const LOCK_DURATION_MS = parseInt(
  process.env.ACCOUNT_LOCK_DURATION_MS || String(30 * 60 * 1000),
  10,
);
const MAX_SESSIONS = parseInt(process.env.MAX_SESSIONS_PER_USER || '5', 10);
const RESET_EXPIRY_MINUTES = parseInt(
  process.env.RESET_PASSWORD_EXPIRY_MINUTES || '15',
  10,
);

// Re-exported for anything that imported it from here before `logAudit`
// moved to `server/audit/log.ts` — same shape, one definition.
export type { RequestMeta };

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshExpiresIn: number;
  user: CurrentUser;
}

/* ============================== LOGIN ============================== */

/**
 * Single email+password entry point for all three roles.
 *
 * There is no "log in as student" switch anywhere in the UI — the role is a
 * property of the account, resolved here from `sca_roles`, and everything
 * downstream (permissions, sidebar, landing page) follows from it.
 *
 * Ported from pms-api `auth.service.ts:114-223`, minus the organization/tenant
 * checks (this is a single-institution app).
 */
export async function login(
  emailInput: string,
  password: string,
  meta: RequestMeta = {},
): Promise<AuthResult> {
  await connectDB();
  const email = emailInput.toLowerCase().trim();

  const user = await User.findOne({ email, isDeleted: false }).lean<IUser>();

  // Same message for "no such user" and "wrong password" — a different one
  // would turn this endpoint into an account-enumeration oracle.
  if (!user) {
    await logAudit('login_failed', null, meta, { email, reason: 'no_such_user' });
    throw new HttpError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new HttpError(
      'This account is deactivated. Contact your administrator.',
      401,
      'ACCOUNT_INACTIVE',
    );
  }

  if (user.accountLockedUntil && user.accountLockedUntil > new Date()) {
    const minutes = Math.ceil(
      (user.accountLockedUntil.getTime() - Date.now()) / 60_000,
    );
    throw new HttpError(
      `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
      401,
      'ACCOUNT_LOCKED',
    );
  }

  const passwordValid = await verifyPassword(password, user.passwordHash);

  if (!passwordValid) {
    const failedCount = (user.failedLoginAttempts || 0) + 1;
    const updates: Record<string, unknown> = { failedLoginAttempts: failedCount };
    if (failedCount >= LOCK_AFTER_ATTEMPTS) {
      updates.accountLockedUntil = new Date(Date.now() + LOCK_DURATION_MS);
    }
    await User.updateOne({ _id: user._id }, { $set: updates });

    await logAudit('login_failed', user._id.toString(), meta, {
      email,
      reason: 'invalid_password',
      attempt: failedCount,
    });
    throw new HttpError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  // Success resets the counter and clears any expired lock in one write.
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        failedLoginAttempts: 0,
        accountLockedUntil: null,
        lastLoginAt: new Date(),
        lastLoginIp: meta.ipAddress ?? null,
      },
    },
  );

  await logAudit('login_success', user._id.toString(), meta, { email });

  return issueAuthResult(user._id.toString(), meta);
}

/* ============================ REFRESH ============================ */

/**
 * Rotate a refresh token: the presented one is revoked and a brand-new session
 * issued (pms-api `auth.service.ts:227-266`).
 *
 * Rotation is what turns a stolen refresh token from permanent access into a
 * detectable, self-limiting event — the thief and the victim cannot both keep
 * refreshing, so one of them is logged out and notices.
 */
export async function refresh(
  refreshTokenValue: string,
  meta: RequestMeta = {},
): Promise<AuthResult> {
  await connectDB();

  const session = await findActiveByRefreshTokenHash(hashToken(refreshTokenValue));
  if (!session) {
    throw new HttpError(
      'Your session has expired. Please log in again.',
      401,
      'SESSION_EXPIRED',
    );
  }

  const user = await User.findOne({
    _id: session.userId,
    isDeleted: false,
  }).lean<IUser>();

  if (!user || !user.isActive) {
    throw new HttpError('Account is no longer active', 401, 'ACCOUNT_INACTIVE');
  }

  await revokeById(session._id.toString(), 'token_rotated');
  await logAudit('token_refreshed', user._id.toString(), meta);

  return issueAuthResult(user._id.toString(), meta);
}

/* ============================= LOGOUT ============================= */

export async function logout(
  sessionId: string,
  userId: string,
  meta: RequestMeta = {},
): Promise<void> {
  await revokeById(sessionId, 'user_logout');
  await logAudit('logout', userId, meta);
}

export async function logoutAll(
  userId: string,
  meta: RequestMeta = {},
): Promise<number> {
  const count = await revokeAllByUserId(userId, 'logout_all');
  await logAudit('logout_all', userId, meta, { count });
  return count;
}

/* ============================= PROFILE ============================= */

/** The full principal shape the client and the sidebar are built from. */
export async function getMe(userId: string): Promise<CurrentUser> {
  await connectDB();

  const user = await User.findOne({
    _id: new Types.ObjectId(userId),
    isDeleted: false,
  }).lean<IUser>();

  if (!user) throw new HttpError('User not found', 401, 'USER_NOT_FOUND');

  const role = await Role.findById(user.roleId).lean<IRole>();
  const klass = user.classId
    ? await Class.findById(user.classId).lean<IClass>()
    : null;
  const permissions = await loadRolePermissions(user.roleId.toString());

  return {
    id: user._id.toString(),
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    displayName: `${user.firstName} ${user.lastName}`.trim(),
    image: user.profileImageUrl ?? null,
    roleId: user.roleId.toString(),
    roleCode: (role?.roleCode ?? 'STUDENT') as RoleCode,
    roleName: role?.roleName ?? 'Student',
    classId: user.classId?.toString() ?? null,
    className: klass?.code ?? null,
    rollNumber: user.rollNumber ?? null,
    department: user.department ?? null,
    permissions,
  };
}

/* ======================== PASSWORD FLOWS ======================== */

export interface ForgotPasswordResult {
  message: string;
  /** Dev-only: the link that would have been emailed. Never set in production. */
  devResetLink?: string;
}

/**
 * Sends a real email when SMTP is configured (`SMTP_USER` +
 * `SMTP_APP_PASSWORD` — see `.env.example`). When it isn't, this falls back to
 * logging the link server-side and — outside production — returning it in the
 * response, so the flow still demos without a mail account on hand.
 *
 * The email-enumeration guarantee holds in every case: an unknown address
 * gets the same generic message and no link, whether or not mail is sent.
 */
export async function forgotPassword(
  emailInput: string,
  meta: RequestMeta = {},
): Promise<ForgotPasswordResult> {
  await connectDB();
  const email = emailInput.toLowerCase().trim();

  const generic = {
    message:
      'If an account exists with that email, a password reset link has been sent.',
  };

  const user = await User.findOne({
    email,
    isActive: true,
    isDeleted: false,
  }).lean<IUser>();

  if (!user) return generic;

  // Invalidate any outstanding tokens so only the newest link works.
  await PasswordToken.updateMany(
    { userId: user._id, usedAt: null },
    { $set: { usedAt: new Date() } },
  );

  const plainToken = crypto.randomBytes(32).toString('hex');

  await PasswordToken.create({
    userId: user._id,
    tokenHash: hashToken(plainToken),
    type: 'reset_password',
    expiresAt: new Date(Date.now() + RESET_EXPIRY_MINUTES * 60_000),
  });

  await logAudit('forgot_password', user._id.toString(), meta, { email });

  const base = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '');
  const link = `${base}/reset-password?token=${plainToken}`;
  const displayName = `${user.firstName} ${user.lastName}`.trim() || user.email;

  const mailResult = await sendMail({
    to: user.email,
    subject: 'Reset your Smart Curriculum password',
    html: resetPasswordTemplate({
      userName: displayName,
      resetLink: link,
      expiresInMinutes: RESET_EXPIRY_MINUTES,
    }),
  });

  if (mailResult.sent) return generic;

  // SMTP isn't configured (or failed) — fall back to the console so the flow
  // is still usable, never surfaced in production where a real inbox should
  // exist.
  console.info(`[auth] password reset link for ${email}: ${link}`);
  return process.env.NODE_ENV === 'production'
    ? generic
    : { ...generic, devResetLink: link };
}

export interface TokenInfo {
  type: 'set_password' | 'reset_password';
  email: string;
  displayName: string;
  expiresAt: Date;
}

/** Validate a set/reset token before showing the password form. */
export async function validatePasswordToken(token: string): Promise<TokenInfo> {
  await connectDB();

  if (!token?.trim()) throw new HttpError('Invalid link', 400, 'INVALID_TOKEN');

  const record = await PasswordToken.findOne({
    tokenHash: hashToken(token.trim()),
  }).lean();

  if (!record) throw new HttpError('This link is not valid', 400, 'INVALID_TOKEN');
  if (record.usedAt)
    throw new HttpError('This link has already been used', 400, 'USED_TOKEN');
  if (record.expiresAt <= new Date())
    throw new HttpError('This link has expired', 400, 'EXPIRED_TOKEN');

  const user = await User.findById(record.userId).lean<IUser>();

  return {
    type: record.type,
    email: user?.email ?? '',
    displayName: `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim(),
    expiresAt: record.expiresAt,
  };
}

export async function resetPassword(
  token: string,
  newPassword: string,
  meta: RequestMeta = {},
): Promise<void> {
  await connectDB();

  const strengthError = validatePasswordStrength(newPassword);
  if (strengthError) throw new HttpError(strengthError, 400, 'WEAK_PASSWORD');

  const record = await PasswordToken.findOne({
    tokenHash: hashToken(token.trim()),
  }).lean();

  if (!record) throw new HttpError('This link is not valid', 400, 'INVALID_TOKEN');
  if (record.usedAt)
    throw new HttpError('This link has already been used', 400, 'USED_TOKEN');
  if (record.expiresAt <= new Date())
    throw new HttpError('This link has expired', 400, 'EXPIRED_TOKEN');

  const user = await User.findById(record.userId).select('passwordHash').lean<IUser>();
  if (user?.passwordHash && (await verifyPassword(newPassword, user.passwordHash))) {
    throw new HttpError(
      'New password must differ from your current one',
      400,
      'SAME_PASSWORD',
    );
  }

  await User.updateOne(
    { _id: record.userId },
    {
      $set: {
        passwordHash: await hashPassword(newPassword),
        passwordChangedAt: new Date(),
        isActive: true,
        failedLoginAttempts: 0,
        accountLockedUntil: null,
      },
    },
  );

  await PasswordToken.updateOne(
    { _id: record._id },
    { $set: { usedAt: new Date() } },
  );

  // Whoever changed the password owns the account now — every other device is
  // logged out, so a stolen session cannot outlive the recovery.
  await revokeAllByUserId(record.userId.toString(), 'password_changed');
  await logAudit('password_reset', record.userId.toString(), meta);
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  meta: RequestMeta = {},
): Promise<void> {
  await connectDB();

  const strengthError = validatePasswordStrength(newPassword);
  if (strengthError) throw new HttpError(strengthError, 400, 'WEAK_PASSWORD');

  const user = await User.findOne({
    _id: new Types.ObjectId(userId),
    isDeleted: false,
  }).lean<IUser>();

  if (!user) throw new HttpError('User not found', 404, 'USER_NOT_FOUND');

  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    throw new HttpError(
      'Your current password is incorrect',
      400,
      'INCORRECT_PASSWORD',
    );
  }

  if (await verifyPassword(newPassword, user.passwordHash)) {
    throw new HttpError(
      'New password must differ from your current one',
      400,
      'SAME_PASSWORD',
    );
  }

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordHash: await hashPassword(newPassword),
        passwordChangedAt: new Date(),
      },
    },
  );

  await revokeAllByUserId(userId, 'password_changed');
  await logAudit('password_changed', userId, meta);
}

/* =========================== INTERNALS =========================== */

/**
 * Mint a session + token pair (pms-api `createAuthResponse`, 647-708).
 *
 * Session eviction runs *before* creation so the cap counts the session we are
 * about to add, not just the ones already there.
 */
async function issueAuthResult(
  userId: string,
  meta: RequestMeta,
): Promise<AuthResult> {
  const profile = await getMe(userId);

  await enforceSessionLimit(userId, MAX_SESSIONS);

  const refreshToken = generateRefreshToken();
  const refreshExpiry = refreshTokenExpirySeconds();

  const session = await createSession({
    userId: new Types.ObjectId(userId),
    refreshTokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + refreshExpiry * 1000),
    ipAddress: meta.ipAddress ?? null,
    userAgent: meta.userAgent ?? null,
  });

  const accessToken = await signAccessToken({
    sub: userId,
    email: profile.email,
    name: profile.displayName,
    image: profile.image,
    roleId: profile.roleId,
    roleCode: profile.roleCode,
    classId: profile.classId,
    sessionId: session._id.toString(),
  });

  return {
    accessToken,
    refreshToken,
    expiresIn: accessTokenExpirySeconds(),
    refreshExpiresIn: refreshExpiry,
    user: profile,
  };
}
