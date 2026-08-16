import { Types } from 'mongoose';
import { AuthAuditLog, type AuthAuditEvent } from '@/server/db/models';

/**
 * The one activity log for the whole app.
 *
 * The collection is still named `sca_auth_audit_logs` — it started as an
 * auth-only trail (`login_success`, `password_changed`, …) — but its shape
 * (`userId`, `event`, `ipAddress`, `userAgent`, `metadata`) was always
 * generic, so rather than migrate to a second collection, administrative
 * actions (`class_created`, `person_deactivated`, …) write to this same one.
 * One place an admin can see "who did what," not two half-empty ones.
 */
export type AuditEvent = AuthAuditEvent;

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Record one event. Never throws — a failed audit write must not break the
 * request it is describing, so a logging failure is swallowed and printed
 * server-side instead of propagated.
 */
export async function logAudit(
  event: AuditEvent,
  userId?: string | null,
  meta?: RequestMeta,
  metadata?: Record<string, unknown>,
): Promise<void> {
  try {
    await AuthAuditLog.create({
      userId: userId ? new Types.ObjectId(userId) : null,
      event,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
      metadata: metadata ?? null,
    });
  } catch (err) {
    console.error('[audit] failed to write log:', err);
  }
}
