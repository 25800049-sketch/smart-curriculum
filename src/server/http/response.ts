import { NextResponse } from 'next/server';
import type { ApiError, ApiSuccess } from '@/lib/types';

/**
 * Uniform response envelope, modelled on pms-api's
 * `src/common/utils/api-response.ts`.
 *
 * Every route returns the same shape, so the client fetch wrapper has exactly
 * one success/failure branch to handle rather than one per endpoint.
 */

export function ok<T>(
  data: T,
  message = 'OK',
  status = 200,
): NextResponse<ApiSuccess<T>> {
  return NextResponse.json({ success: true as const, message, data }, { status });
}

export function created<T>(data: T, message = 'Created') {
  return ok(data, message, 201);
}

export function fail(
  message: string,
  status = 400,
  code?: string,
  details?: unknown,
): NextResponse<ApiError> {
  return NextResponse.json(
    { success: false as const, message, code, details },
    { status },
  );
}

export const unauthorized = (message = 'Authentication required') =>
  fail(message, 401, 'UNAUTHORIZED');

export const forbidden = (message = 'You do not have permission to do that') =>
  fail(message, 403, 'FORBIDDEN');

export const notFound = (message = 'Not found') => fail(message, 404, 'NOT_FOUND');

export const conflict = (message: string) => fail(message, 409, 'CONFLICT');

export const badRequest = (message: string, details?: unknown) =>
  fail(message, 400, 'BAD_REQUEST', details);

export const serverError = (message = 'Something went wrong') =>
  fail(message, 500, 'INTERNAL_ERROR');

/**
 * A thrown error carrying its own HTTP status, so deep service code can reject a
 * request without threading a Response object back up through every caller.
 */
export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number = 400,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/** Convert any thrown value into a response. Unknown errors never leak details. */
export function toErrorResponse(err: unknown): NextResponse<ApiError> {
  if (err instanceof HttpError) return fail(err.message, err.status, err.code);

  // Mongo duplicate key — surfaces as a 409 rather than an opaque 500.
  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: unknown }).code === 11000
  ) {
    return conflict('That record already exists');
  }

  console.error('[api] unhandled error:', err);
  return serverError();
}
