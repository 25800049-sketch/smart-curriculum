import { connectDB } from '@/server/db/mongoose';
import { AuthAuditLog, User, type IAuthAuditLog, type AuthAuditEvent } from '@/server/db/models';

/**
 * Read side of the activity log — see `server/audit/log.ts` for the write
 * side (`logAudit`), called from every mutating admin/auth action.
 */

export interface AuditLogRow {
  id: string;
  event: AuthAuditEvent;
  actorName: string | null;
  actorEmail: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditSummary {
  totalEvents: number;
  eventsToday: number;
  failedLoginsToday: number;
  activeActorsToday: number;
}

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 300;

export async function listAuditLog(filter?: {
  event?: string;
  limit?: number;
}): Promise<AuditLogRow[]> {
  await connectDB();

  const query: Record<string, unknown> = {};
  if (filter?.event) query.event = filter.event;

  const logs = await AuthAuditLog.find(query)
    .sort({ createdAt: -1 })
    .limit(Math.min(filter?.limit ?? DEFAULT_LIMIT, MAX_LIMIT))
    .lean<IAuthAuditLog[]>();

  const actorIds = [...new Set(logs.filter((l) => l.userId).map((l) => l.userId!.toString()))];
  const actors = actorIds.length
    ? await User.find({ _id: { $in: actorIds } })
        .select('firstName lastName email')
        .lean()
    : [];
  const actorById = new Map(actors.map((a) => [a._id.toString(), a]));

  return logs.map((log) => {
    const actor = log.userId ? actorById.get(log.userId.toString()) : null;
    return {
      id: log._id.toString(),
      event: log.event,
      actorName: actor ? `${actor.firstName} ${actor.lastName}`.trim() : null,
      actorEmail: actor?.email ?? null,
      ipAddress: log.ipAddress ?? null,
      userAgent: log.userAgent ?? null,
      metadata: log.metadata ?? null,
      createdAt: log.createdAt.toISOString(),
    };
  });
}

/** Stat-card summary — today is server local time, matching the audit table itself. */
export async function getAuditSummary(): Promise<AuditSummary> {
  await connectDB();

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [totalEvents, todayLogs] = await Promise.all([
    AuthAuditLog.countDocuments(),
    AuthAuditLog.find({ createdAt: { $gte: startOfToday } })
      .select('event userId')
      .lean<Pick<IAuthAuditLog, 'event' | 'userId'>[]>(),
  ]);

  const failedLoginsToday = todayLogs.filter((l) => l.event === 'login_failed').length;
  const activeActorsToday = new Set(
    todayLogs.filter((l) => l.userId).map((l) => l.userId!.toString()),
  ).size;

  return {
    totalEvents,
    eventsToday: todayLogs.length,
    failedLoginsToday,
    activeActorsToday,
  };
}
