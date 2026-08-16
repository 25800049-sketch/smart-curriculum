import { HttpError } from './response';

/**
 * Minimal fixed-window rate limiter, standing in for pms-api's
 * `@nestjs/throttler` decorators.
 *
 * **Known limitation:** the counter lives in process memory, so on a
 * multi-instance serverless deployment each instance enforces its own window —
 * the effective limit is `limit × instances`. That is a deliberate trade for a
 * prototype: it stops naive credential stuffing from a single client without
 * introducing a Redis dependency the project explicitly excludes. A production
 * deployment should move this into Mongo (a TTL-indexed counter collection) or
 * an edge rate limiter.
 *
 * Note this is *defence in depth*, not the primary control: per-account lockout
 * after N failed logins (`service.ts`) is enforced in the database and therefore
 * holds across every instance.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/** Opportunistic sweep so the map cannot grow without bound. */
function evictExpired(now: number): void {
  if (buckets.size < 5_000) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export interface RateLimitOptions {
  /** Requests permitted per window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
}

/**
 * Throws 429 when the caller exceeds the window.
 * `key` should combine the route and the client identity, e.g. `login:1.2.3.4`.
 */
export function enforceRateLimit(
  key: string,
  { limit, windowMs }: RateLimitOptions,
): void {
  const now = Date.now();
  evictExpired(now);

  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  existing.count += 1;

  if (existing.count > limit) {
    const retryIn = Math.ceil((existing.resetAt - now) / 1000);
    throw new HttpError(
      `Too many requests. Please try again in ${retryIn} second${retryIn === 1 ? '' : 's'}.`,
      429,
      'RATE_LIMITED',
    );
  }
}
