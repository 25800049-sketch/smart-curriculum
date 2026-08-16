import type { NextRequest } from 'next/server';
import type { ZodType } from 'zod';
import { HttpError } from './response';

/** Client IP + user agent, recorded on sessions and audit rows. */
export function getRequestMeta(req: NextRequest): {
  ipAddress: string | null;
  userAgent: string | null;
} {
  // Behind Vercel/any proxy the socket address is the proxy's, so prefer the
  // forwarded chain and take its first (client-most) entry.
  const forwarded = req.headers.get('x-forwarded-for');
  const ipAddress =
    forwarded?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || null;

  return { ipAddress, userAgent: req.headers.get('user-agent') };
}

/**
 * Parse and validate a JSON body against a Zod schema.
 *
 * Validation lives at the edge of the server so handlers below this point can
 * treat their inputs as already-correct — the same job `ValidationPipe` +
 * class-validator DTOs do in pms-api.
 */
export async function parseBody<T>(
  req: NextRequest,
  schema: ZodType<T>,
): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError('Request body must be valid JSON', 400, 'INVALID_JSON');
  }

  const result = schema.safeParse(raw);
  if (!result.success) {
    const first = result.error.issues[0];
    const field = first?.path.join('.') || 'body';
    throw new HttpError(
      `${field}: ${first?.message ?? 'is invalid'}`,
      400,
      'VALIDATION_ERROR',
    );
  }

  return result.data;
}

/** Validate query params the same way. */
export function parseQuery<T>(req: NextRequest, schema: ZodType<T>): T {
  const raw = Object.fromEntries(req.nextUrl.searchParams.entries());
  const result = schema.safeParse(raw);
  if (!result.success) {
    const first = result.error.issues[0];
    const field = first?.path.join('.') || 'query';
    throw new HttpError(
      `${field}: ${first?.message ?? 'is invalid'}`,
      400,
      'VALIDATION_ERROR',
    );
  }
  return result.data;
}
