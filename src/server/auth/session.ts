import { Types } from 'mongoose';
import { connectDB } from '@/server/db/mongoose';
import { Session, type ISession, type RevokeReason } from '@/server/db/models';

/**
 * Session repository — the Mongo-only replacement for pms-api's
 * `SessionRepository`, which mirrored every write into Redis.
 *
 * Removing Redis was subtractive, not a redesign: in pms-api Redis was a cache
 * whose every miss already fell back to this same collection
 * (`strategies/jwt.strategy.ts:71-87`). Deleting the fast path leaves the
 * semantics identical, just with one more round-trip per request.
 */

export interface CreateSessionInput {
  userId: Types.ObjectId;
  refreshTokenHash: string;
  expiresAt: Date;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function createSession(
  input: CreateSessionInput,
): Promise<ISession> {
  await connectDB();
  const doc = await Session.create(input);
  return doc.toObject() as ISession;
}

/** Look up a live session by the *hash* of a presented refresh token. */
export async function findActiveByRefreshTokenHash(
  refreshTokenHash: string,
): Promise<ISession | null> {
  await connectDB();
  return Session.findOne({
    refreshTokenHash,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  }).lean<ISession>();
}

/** Validate a `sessionId` carried inside an access token. */
export async function findActiveById(
  sessionId: string,
): Promise<ISession | null> {
  if (!Types.ObjectId.isValid(sessionId)) return null;
  await connectDB();
  return Session.findOne({
    _id: new Types.ObjectId(sessionId),
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  }).lean<ISession>();
}

export async function revokeById(
  sessionId: string,
  reason: RevokeReason,
): Promise<void> {
  await connectDB();
  await Session.updateOne(
    { _id: new Types.ObjectId(sessionId), revokedAt: null },
    { $set: { revokedAt: new Date(), revokeReason: reason } },
  );
}

export async function revokeAllByUserId(
  userId: string,
  reason: RevokeReason,
): Promise<number> {
  await connectDB();
  const result = await Session.updateMany(
    { userId: new Types.ObjectId(userId), revokedAt: null },
    { $set: { revokedAt: new Date(), revokeReason: reason } },
  );
  return result.modifiedCount;
}

export async function listActiveByUserId(userId: string) {
  await connectDB();
  return Session.find({
    userId: new Types.ObjectId(userId),
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .sort({ createdAt: 1 }) // oldest first — eviction order
    .select('_id createdAt ipAddress userAgent')
    .lean();
}

/**
 * Cap concurrent sessions per user (pms-api `auth.service.ts:661-669`).
 *
 * Called *before* issuing a new session, so we evict down to `max - 1` to leave
 * room for the one about to be created. Oldest sessions go first — a user
 * logging in on a 6th device loses their least-recently-established one, not
 * the device they are holding.
 */
export async function enforceSessionLimit(
  userId: string,
  max: number,
): Promise<void> {
  const active = await listActiveByUserId(userId);
  if (active.length < max) return;

  const excess = active.slice(0, active.length - max + 1).map((s) => s._id);
  if (excess.length === 0) return;

  await Session.updateMany(
    { _id: { $in: excess } },
    {
      $set: {
        revokedAt: new Date(),
        revokeReason: 'session_limit_exceeded' satisfies RevokeReason,
      },
    },
  );
}
