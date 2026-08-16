import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import crypto from 'crypto';
import type { RoleCode } from '@/lib/types';

/**
 * Split-token model, ported from pms-api:
 *
 *  - **Access token** — a stateless JWT (default 15 min). Verifiable without
 *    touching the database, so most requests cost one HMAC check.
 *  - **Refresh token** — opaque random bytes. Only its SHA-256 hash is stored
 *    (`sca_sessions.refreshTokenHash`), so a database leak yields nothing that
 *    can be replayed as a login.
 *
 * We use `jose` rather than `jsonwebtoken` because it runs on the Edge runtime
 * (Web Crypto only, no Node built-ins) — which keeps the door open for verifying
 * tokens inside `middleware.ts` if we ever need more than a cookie check there.
 */

/**
 * Our own claims. Kept separate from `JWTPayload` because that type carries an
 * index signature (`[k: string]: unknown`), which makes `Omit<…, keyof
 * JWTPayload>` erase every property — so the two are intersected, never
 * extended.
 */
export interface AccessTokenClaims {
  sub: string; // user id
  email: string;
  name: string;
  image: string | null;
  roleId: string;
  roleCode: RoleCode;
  classId: string | null; // students only — avoids a lookup on every request
  sessionId: string; // the refresh-session this access token belongs to
}

export type AccessTokenPayload = AccessTokenClaims & JWTPayload;

function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  return new TextEncoder().encode(secret);
}

export function accessTokenExpirySeconds(): number {
  return parseInt(process.env.JWT_ACCESS_EXPIRY || '900', 10);
}

export function refreshTokenExpirySeconds(): number {
  return parseInt(process.env.JWT_REFRESH_EXPIRY || '604800', 10);
}

export async function signAccessToken(
  claims: AccessTokenClaims,
): Promise<string> {
  const expiry = accessTokenExpirySeconds();
  return new SignJWT({ ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${expiry}s`)
    .sign(getSecret());
}

export async function verifyAccessToken(
  token: string,
): Promise<AccessTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      algorithms: ['HS256'],
    });
    return payload as AccessTokenPayload;
  } catch {
    // Expired, tampered, or malformed — all indistinguishable to the caller by
    // design, so a probe can't learn which.
    return null;
  }
}

/** Opaque refresh token: 256 bits of entropy, never derived from user data. */
export function generateRefreshToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/** SHA-256 — fast and non-reversible; the token itself is already high-entropy,
 *  so a slow KDF like bcrypt would buy nothing here. */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
