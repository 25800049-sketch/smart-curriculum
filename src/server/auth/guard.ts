import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAccessToken, type AccessTokenPayload } from './tokens';
import { findActiveById } from './session';
import { loadRolePermissions } from './permissions';
import { hasAllPermissions, hasAnyPermission } from '@/lib/permissions';
import { validateCsrf } from './csrf';
import { ACCESS_TOKEN_COOKIE } from '@/lib/constants';
import { forbidden, unauthorized, toErrorResponse } from '@/server/http/response';
import type { RoleCode } from '@/lib/types';

/**
 * The authenticated principal attached to a request — the Next.js equivalent of
 * pms-api's `CurrentUserContext`, produced by its `JwtStrategy.validate()`.
 */
export interface AuthContext {
  id: string;
  email: string;
  name: string;
  image: string | null;
  roleId: string;
  roleCode: RoleCode;
  classId: string | null;
  sessionId: string;
  permissions: string[];
  /** How the caller proved identity — decides whether CSRF applies. */
  method: 'bearer' | 'cookie';
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Turn a verified JWT payload into a full principal.
 *
 * The session lookup is what makes logout and password-change take effect
 * *immediately* rather than whenever the 15-minute JWT happens to expire: the
 * token stays cryptographically valid, but its `sessionId` no longer resolves to
 * a live row. This is the DB read that Redis used to absorb in pms-api.
 */
async function buildContext(
  payload: AccessTokenPayload,
  method: 'bearer' | 'cookie',
): Promise<AuthContext | null> {
  const session = await findActiveById(payload.sessionId);
  if (!session) return null;

  const permissions = await loadRolePermissions(payload.roleId);

  return {
    id: payload.sub,
    email: payload.email,
    name: payload.name ?? '',
    image: payload.image ?? null,
    roleId: payload.roleId,
    roleCode: payload.roleCode,
    classId: payload.classId ?? null,
    sessionId: payload.sessionId,
    permissions,
    method,
  };
}

/**
 * Resolve the caller from a request.
 *
 * Bearer header wins over cookie so that API clients (curl, Postman, a future
 * mobile app) behave predictably even in a browser session.
 */
export async function resolveAuth(
  req: NextRequest,
): Promise<AuthContext | null> {
  const authHeader = req.headers.get('authorization');

  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    const payload = await verifyAccessToken(authHeader.slice(7).trim());
    if (!payload) return null;
    return buildContext(payload, 'bearer');
  }

  const cookieToken = req.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!cookieToken) return null;

  const payload = await verifyAccessToken(cookieToken);
  if (!payload) return null;
  return buildContext(payload, 'cookie');
}

/**
 * Resolve the caller inside a **server component**, where there is no
 * `NextRequest` — only the ambient cookie store. Bearer auth is impossible
 * here, so this is always cookie-based.
 */
export async function resolveAuthFromCookies(): Promise<AuthContext | null> {
  const store = await cookies();
  const token = store.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) return null;

  const payload = await verifyAccessToken(token);
  if (!payload) return null;
  return buildContext(payload, 'cookie');
}

export interface GuardOptions {
  /** Caller must hold **all** of these. */
  permissions?: readonly string[];
  /** Caller must hold **at least one** of these. */
  anyPermission?: readonly string[];
  /** Skip the CSRF check on an unsafe method (only for endpoints that manage
   *  their own, e.g. login, which has no session yet). */
  skipCsrf?: boolean;
}

type Handler<Ctx> = (
  req: NextRequest,
  ctx: Ctx,
  auth: AuthContext,
) => Promise<Response> | Response;

/**
 * The Next.js analogue of pms-api's `@UseGuards(JwtAuthGuard, PermissionsGuard)`
 * plus `@RequirePermissions(...)`.
 *
 *   export const GET = withAuth(handler, { permissions: ['analytics.class'] })
 *
 * Order of checks mirrors the Nest pipeline: authenticate → CSRF → authorize.
 */
export function withAuth<Ctx = unknown>(
  handler: Handler<Ctx>,
  options: GuardOptions = {},
) {
  return async (req: NextRequest, ctx: Ctx): Promise<Response> => {
    try {
      const auth = await resolveAuth(req);
      if (!auth) return unauthorized('Your session has expired. Please log in again.');

      // CSRF applies only to cookie-authenticated mutations. A cross-origin page
      // can force the browser to attach our cookies, but it cannot set an
      // Authorization header without a CORS preflight we never approve — so
      // bearer-authenticated calls are structurally immune and skip this.
      if (
        auth.method === 'cookie' &&
        !SAFE_METHODS.has(req.method) &&
        !options.skipCsrf &&
        !validateCsrf(req)
      ) {
        return forbidden('CSRF token missing or invalid');
      }

      if (
        options.permissions?.length &&
        !hasAllPermissions(auth.permissions, options.permissions)
      ) {
        return forbidden();
      }

      if (
        options.anyPermission?.length &&
        !hasAnyPermission(auth.permissions, options.anyPermission)
      ) {
        return forbidden();
      }

      return await handler(req, ctx, auth);
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}

/**
 * Wrapper for routes that need no authentication but still want uniform error
 * handling (login, password reset, token validation).
 */
export function withPublic<Ctx = unknown>(
  handler: (req: NextRequest, ctx: Ctx) => Promise<Response> | Response,
) {
  return async (req: NextRequest, ctx: Ctx): Promise<Response> => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}

/** Escape hatch for the rare handler that must construct its own response. */
export function noContent(): NextResponse {
  return new NextResponse(null, { status: 204 });
}
