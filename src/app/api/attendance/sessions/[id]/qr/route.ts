import { withAuth } from '@/server/auth/guard';
import { getCurrentToken } from '@/server/attendance/service';
import { buildScanUrl, msUntilNextWindow } from '@/server/attendance/qr';
import { ok } from '@/server/http/response';
import { QR_WINDOW_SECONDS } from '@/lib/constants';

/**
 * GET /api/attendance/sessions/:id/qr — the token for the current time window.
 *
 * The teacher's screen polls this every ~10 seconds. The response deliberately
 * carries `refreshInMs` so the client re-fetches *aligned to the window
 * boundary* rather than on its own drifting timer — otherwise a client that
 * started mid-window would spend half of every window showing a code that is
 * about to expire.
 *
 * `qrSecret` never appears in the response; only the derived token does.
 */
export const GET = withAuth<{ params: Promise<{ id: string }> }>(
  async (_req, ctx, auth) => {
    const { id } = await ctx.params;
    const { token, expiresAt } = await getCurrentToken(id, auth.id);

    return ok(
      {
        token,
        url: buildScanUrl(token),
        expiresAt,
        refreshInMs: msUntilNextWindow(),
        windowSeconds: QR_WINDOW_SECONDS,
      },
      'QR token issued',
    );
  },
  { permissions: ['attendance.session.create'] },
);
