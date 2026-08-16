/**
 * Names shared by the server (which sets the cookies) and the browser (which
 * reads the CSRF cookie back and echoes it as a header).
 *
 * Kept isomorphic on purpose: `src/server/auth/cookies.ts` imports `next/server`
 * and must never end up in a client bundle, so the client cannot import the
 * names from there.
 */

/** Short-lived JWT. HttpOnly + path `/` so server components can read it too. */
export const ACCESS_TOKEN_COOKIE = 'sca_access_token';
/** Opaque refresh token. HttpOnly, narrowly scoped to the auth endpoints. */
export const REFRESH_TOKEN_COOKIE = 'sca_refresh_token';
/** Readable by JS — the double-submit partner of the CSRF header. */
export const CSRF_TOKEN_COOKIE = 'csrf-token';
/** Contentless marker so `proxy.ts` can redirect without touching the database. */
export const LOGGED_IN_COOKIE = 'sca_logged_in';

export const CSRF_HEADER = 'x-csrf-token';

/** Refresh cookie scope — it is only ever presented to `/api/auth/*`. */
export const REFRESH_COOKIE_PATH = '/api/auth';

/** How long a rotating attendance QR stays valid, in seconds. */
export const QR_WINDOW_SECONDS = 10;

/**
 * Extra windows accepted beyond the current one. 1 means a token minted in the
 * previous window still works, giving a scan up to ~2 windows (~20s) to travel
 * from camera to server — enough for slow phones and modest clock skew.
 */
export const QR_GRACE_WINDOWS = 1;

/** Attendance below this percentage flags a student as at-risk. */
export const ATTENDANCE_RISK_THRESHOLD = 75;
