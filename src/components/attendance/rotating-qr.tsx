'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface QrPayload {
  token: string;
  url: string;
  expiresAt: number;
  refreshInMs: number;
  windowSeconds: number;
}

/**
 * The rotating attendance QR, projected on the classroom screen.
 *
 * Two details make this work in a real room rather than only in theory:
 *
 * 1. **Boundary-aligned refetching.** The server returns `refreshInMs` — the
 *    time left in the *current* window — and we schedule the next fetch to that,
 *    not to a fixed 10s interval. A client that mounted mid-window would
 *    otherwise spend half of every window displaying a code about to expire, and
 *    students would see intermittent "already refreshed" errors that look random.
 *
 * 2. **Rendered to a canvas at high error correction.** Level M survives a
 *    projector's contrast loss and a phone camera at the back of a lecture hall;
 *    the default (L) does not, reliably.
 */
export function RotatingQr({
  sessionId,
  onError,
  className,
}: {
  sessionId: string;
  onError?: (message: string) => void;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [payload, setPayload] = useState<QrPayload | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelled = useRef(false);
  /**
   * The polling loop is self-scheduling, so it must reference itself. Holding it
   * in a ref rather than calling the `useCallback` binding from inside its own
   * initializer avoids the temporal-dead-zone hazard of `setTimeout(fetchToken)`
   * appearing before `fetchToken` is assigned.
   */
  const loopRef = useRef<() => void>(() => {});

  const fetchToken = useCallback(async () => {
    if (cancelled.current) return;

    try {
      const next = await api.get<QrPayload>(
        `/api/attendance/sessions/${sessionId}/qr`,
      );
      if (cancelled.current) return;

      setPayload(next);
      setFailed(null);

      // Land just past the boundary so the new window is definitely current.
      timeoutRef.current = setTimeout(() => loopRef.current(), next.refreshInMs + 150);
    } catch (err) {
      if (cancelled.current) return;
      const message = err instanceof Error ? err.message : 'Could not refresh the code';
      setFailed(message);
      onError?.(message);
      // Back off, but keep trying — a transient network blip should recover on
      // its own rather than leaving a dead code on the projector.
      timeoutRef.current = setTimeout(() => loopRef.current(), 3_000);
    }
  }, [sessionId, onError]);

  useEffect(() => {
    loopRef.current = fetchToken;
  }, [fetchToken]);

  useEffect(() => {
    cancelled.current = false;
    // Kicks off the polling loop. State lands in a promise callback, after the
    // render commits — this is a subscription, not a synchronous cascade.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchToken();
    return () => {
      cancelled.current = true;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [fetchToken]);

  // Paint the code whenever the token changes.
  useEffect(() => {
    if (!payload || !canvasRef.current) return;
    QRCode.toCanvas(canvasRef.current, payload.url, {
      width: 340,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#16202e', light: '#ffffff' },
    }).catch(() => setFailed('Could not draw the QR code'));
  }, [payload]);

  // Countdown, so the room can see the code is alive and about to change.
  useEffect(() => {
    if (!payload) return;
    const tick = () => {
      const remaining = Math.max(
        0,
        Math.ceil((payload.expiresAt - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [payload]);

  return (
    <div className={cn('flex flex-col items-center', className)}>
      <div className="relative rounded-md border border-rule bg-white p-4">
        <canvas
          ref={canvasRef}
          aria-label="Attendance QR code"
          className="block size-[280px] sm:size-[340px]"
        />
        {!payload && !failed ? (
          <div className="absolute inset-4 grid place-items-center bg-white">
            <span className="font-mono text-[11px] uppercase tracking-widest text-ink-4">
              Generating
            </span>
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex items-center gap-3">
        {failed ? (
          <span className="font-mono text-[11px] uppercase tracking-widest text-live">
            {failed}
          </span>
        ) : (
          <>
            <span
              aria-hidden
              className="relative grid size-4 place-items-center"
              title={`Refreshes every ${payload?.windowSeconds ?? 10}s`}
            >
              <span className="size-1.5 rounded-full bg-free-deep live-dot" />
            </span>
            <span className="font-mono text-[11px] uppercase tracking-widest text-ink-3">
              Refreshes in {secondsLeft}s
            </span>
          </>
        )}
      </div>

      <p className="mt-2 max-w-xs text-center text-[13px] text-ink-3">
        A screenshot of this code stops working within seconds.
      </p>
    </div>
  );
}
