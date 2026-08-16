import crypto from 'crypto';
import { QR_WINDOW_SECONDS, QR_GRACE_WINDOWS } from '@/lib/constants';

/**
 * Rotating QR tokens.
 *
 * ## The problem
 *
 * A QR code that identifies an attendance session is, by itself, a password
 * that can be photographed and forwarded. A student sitting at home receives a
 * screenshot on WhatsApp and marks themselves present. Static QR attendance is
 * proxy attendance with extra steps.
 *
 * ## The approach
 *
 * Make the token a function of **time**, not just of the session:
 *
 *     window = floor(now / 10s)
 *     sig    = HMAC-SHA256(session.qrSecret, "sessionId:window")
 *     token  = base64url("v1.sessionId.window.sig")
 *
 * The teacher's screen refetches every 10 seconds, so the projected code is
 * continuously replaced. A forwarded screenshot is dead long before it can be
 * sent, read, and acted on.
 *
 * Three properties make this hold:
 *
 *  - `qrSecret` is generated server-side, stored with `select: false`, and
 *    never serialized to any client. Without it a token cannot be forged, even
 *    by someone who has seen a hundred valid ones.
 *  - Verification recomputes the HMAC and compares in constant time, so the
 *    signature cannot be brute-forced a byte at a time.
 *  - The previous window is also accepted (`QR_GRACE_WINDOWS`), giving a scan
 *    ~10–20s to travel from camera to server. Without this grace, a token minted
 *    at 9.9s into a window would fail for a slow phone — and the failure would
 *    look random to the user, which is worse than an insecure system because
 *    nobody would trust the working case either.
 *
 * Replay within the accepted window is harmless: `sca_attendance_records` has a
 * unique index on `{sessionId, studentId}`, so a second mark is a no-op rather
 * than a duplicate — and it would mark the *scanner*, who is by definition
 * present anyway.
 */

const VERSION = 'v1';
/** 16 bytes of the digest — 128 bits, far beyond guessable in a 20s window. */
const SIG_BYTES = 16;

export function generateQrSecret(): string {
  return crypto.randomBytes(32).toString('hex');
}

/** The current time window index. Exported so the UI can show a countdown. */
export function currentWindow(now: number = Date.now()): number {
  return Math.floor(now / (QR_WINDOW_SECONDS * 1000));
}

/** Milliseconds until the current window rolls over. */
export function msUntilNextWindow(now: number = Date.now()): number {
  const windowMs = QR_WINDOW_SECONDS * 1000;
  return windowMs - (now % windowMs);
}

function sign(secret: string, sessionId: string, window: number): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${sessionId}:${window}`)
    .digest('hex')
    .slice(0, SIG_BYTES * 2);
}

export interface MintedToken {
  token: string;
  /** Epoch ms at which this token stops being accepted. */
  expiresAt: number;
  window: number;
}

/** Mint the token for the current window. */
export function mintToken(
  sessionId: string,
  qrSecret: string,
  now: number = Date.now(),
): MintedToken {
  const window = currentWindow(now);
  const sig = sign(qrSecret, sessionId, window);
  const raw = `${VERSION}.${sessionId}.${window}.${sig}`;

  return {
    token: Buffer.from(raw, 'utf8').toString('base64url'),
    // Valid through the grace windows that follow the one it was minted in.
    expiresAt: (window + 1 + QR_GRACE_WINDOWS) * QR_WINDOW_SECONDS * 1000,
    window,
  };
}

export type TokenVerdict =
  | { ok: true; sessionId: string; window: number }
  | { ok: false; reason: 'malformed' | 'expired' | 'invalid_signature' };

/** Extract the session id without verifying — for loading the secret to check against. */
export function peekSessionId(token: string): string | null {
  try {
    const parts = Buffer.from(token, 'base64url').toString('utf8').split('.');
    if (parts.length !== 4 || parts[0] !== VERSION) return null;
    return /^[a-f0-9]{24}$/i.test(parts[1]) ? parts[1] : null;
  } catch {
    return null;
  }
}

/**
 * Verify a scanned token against the session's secret.
 *
 * Order matters: the window is checked before the signature so an old token
 * reports "expired" rather than the misleading "invalid signature".
 */
export function verifyToken(
  token: string,
  qrSecret: string,
  now: number = Date.now(),
): TokenVerdict {
  let raw: string;
  try {
    raw = Buffer.from(token, 'base64url').toString('utf8');
  } catch {
    return { ok: false, reason: 'malformed' };
  }

  const parts = raw.split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) {
    return { ok: false, reason: 'malformed' };
  }

  const [, sessionId, windowStr, sig] = parts;
  const window = Number(windowStr);
  if (!Number.isInteger(window)) return { ok: false, reason: 'malformed' };

  const nowWindow = currentWindow(now);
  // Accept this window and the grace windows behind it. A token from the
  // *future* is never accepted — that would only happen with a forged clock.
  if (window > nowWindow || window < nowWindow - QR_GRACE_WINDOWS) {
    return { ok: false, reason: 'expired' };
  }

  const expected = sign(qrSecret, sessionId, window);

  // Constant-time compare: a byte-by-byte early exit would leak how much of a
  // guessed signature was correct.
  if (
    sig.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
  ) {
    return { ok: false, reason: 'invalid_signature' };
  }

  return { ok: true, sessionId, window };
}

/** The absolute URL a QR code encodes. Must be reachable from a phone. */
export function buildScanUrl(token: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(
    /\/$/,
    '',
  );
  return `${base}/attend/${token}`;
}
