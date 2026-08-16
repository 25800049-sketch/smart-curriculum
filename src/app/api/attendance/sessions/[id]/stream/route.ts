import type { NextRequest } from 'next/server';
import { resolveAuth } from '@/server/auth/guard';
import { hasPermission } from '@/lib/permissions';
import { getRoster, getSessionForTeacher } from '@/server/attendance/service';

/**
 * GET /api/attendance/sessions/:id/stream — live roster over Server-Sent Events.
 *
 * ## Why SSE and not WebSockets
 *
 * The data only ever flows one way: server → teacher's screen. SSE is plain
 * HTTP, so it inherits our cookie auth, needs no separate server, and
 * reconnects on its own. A WebSocket would add a second protocol and a second
 * auth path for no gain.
 *
 * ## Why polling inside the stream, and not change streams
 *
 * Mongo change streams would be the elegant answer, but they require a replica
 * set and behave differently across Atlas tiers. Polling every 2 seconds is
 * boring, works identically everywhere, and at roster scale (tens of rows over
 * two indexed queries) costs almost nothing. For a demo that must not fail on
 * unfamiliar infrastructure, that trade is worth taking.
 *
 * Only changed rosters are pushed — the previous payload is compared before
 * sending, so an idle class produces heartbeats rather than a stream of
 * identical frames.
 */

export const dynamic = 'force-dynamic';
/** Node runtime: this uses Mongoose, which cannot run on the Edge. */
export const runtime = 'nodejs';

const POLL_INTERVAL_MS = 2_000;
const HEARTBEAT_INTERVAL_MS = 25_000;
/** Proxies commonly cut idle connections at 60s; EventSource will reconnect. */
const MAX_STREAM_MS = 10 * 60 * 1000;

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;

  // Guarded by hand rather than `withAuth`, because the wrapper returns a JSON
  // envelope and this endpoint must return a stream.
  const auth = await resolveAuth(req);
  if (!auth) {
    return new Response('Unauthorized', { status: 401 });
  }
  if (!hasPermission(auth.permissions, 'attendance.session.read')) {
    return new Response('Forbidden', { status: 403 });
  }

  // Ownership check — throws 403/404 through if this is not the teacher's session.
  await getSessionForTeacher(id, auth.id);

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      let lastPayload = '';
      let lastHeartbeat = Date.now();
      const startedAt = Date.now();

      const send = (event: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(timer);
        try {
          controller.close();
        } catch {
          // Already closed by the runtime — nothing to do.
        }
      };

      // The client aborts on unmount or navigation; without this the interval
      // would keep querying Mongo for a page nobody is looking at.
      req.signal.addEventListener('abort', cleanup);

      const tick = async () => {
        if (closed) return;

        if (Date.now() - startedAt > MAX_STREAM_MS) {
          send('bye', { reason: 'max_duration' });
          cleanup();
          return;
        }

        try {
          const roster = await getRoster(id);
          const payload = JSON.stringify(roster);

          if (payload !== lastPayload) {
            lastPayload = payload;
            send('roster', {
              roster,
              marked: roster.filter(
                (r) => r.status === 'present' || r.status === 'late',
              ).length,
              total: roster.length,
            });
            lastHeartbeat = Date.now();
          } else if (Date.now() - lastHeartbeat > HEARTBEAT_INTERVAL_MS) {
            // Keeps intermediaries from treating the connection as dead.
            controller.enqueue(encoder.encode(': keepalive\n\n'));
            lastHeartbeat = Date.now();
          }
        } catch (err) {
          send('error', { message: (err as Error).message });
          cleanup();
        }
      };

      const timer = setInterval(tick, POLL_INTERVAL_MS);
      await tick(); // send the first frame immediately, not 2s late
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      // Tells nginx not to buffer the stream, which would defeat the point.
      'x-accel-buffering': 'no',
    },
  });
}
