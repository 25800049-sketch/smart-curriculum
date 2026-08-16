'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, ErrorNote } from '@/components/ui';

const READER_ID = 'sca-qr-reader';

/**
 * Camera-based QR scanner.
 *
 * `html5-qrcode` is imported dynamically because it touches `navigator` and
 * `document` at module scope — a static import would break the server render of
 * this route entirely.
 *
 * On a successful decode we extract the token from the scanned URL and navigate
 * to `/attend/<token>`, reusing the exact same landing page the phone camera
 * reaches. One code path for marking, two ways in.
 */
export function ScannerClient() {
  const router = useRouter();
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(
    null,
  );
  /**
   * Guards against a real bug: `html5-qrcode` keeps decoding and firing its
   * success callback on every video frame until the camera stream has actually
   * closed — which takes a moment. A QR that's easy to read gets decoded two
   * or three times before the first `stop()` finishes, so a naive handler
   * calls `scanner.stop()` a second time while the first is still in flight.
   * By then the library considers itself already stopped and throws
   * synchronously from inside its own scan loop — outside any `try`/`catch`
   * or `.catch()` in this file, so it surfaced as an uncaught error even
   * though the attendance mark underneath it had already succeeded.
   *
   * The fix is to make "a code was found" a one-time event: the first decode
   * flips this flag and every frame-callback invocation after that (there
   * will be several, in the gap before the camera actually turns off) is
   * ignored outright, so `stop()` is only ever called once.
   */
  const handledRef = useRef(false);

  useEffect(() => {
    // Stop the camera when the component unmounts, or the light stays on.
    return () => {
      stopScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Stop the scanner exactly once, tolerating a scanner that's already stopped. */
  async function stopScanner() {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (!scanner) return;
    try {
      await scanner.stop();
      scanner.clear();
    } catch {
      // Already stopped (or never fully started) — nothing more to do. This
      // is the expected outcome on the second call, not a failure.
    }
  }

  async function start() {
    setError(null);
    setScanning(true);
    handledRef.current = false;

    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const scanner = new Html5Qrcode(READER_ID);
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: 'environment' }, // rear camera on a phone
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decoded) => {
          // See `handledRef` above — this callback keeps firing after the
          // first hit, right up until the camera stream actually closes.
          if (handledRef.current) return;

          const token = extractToken(decoded);
          if (!token) {
            setError('That QR code is not an attendance code.');
            return;
          }

          handledRef.current = true;
          setScanning(false);
          stopScanner();
          router.push(`/attend/${token}`);
        },
        () => {
          // Fires continuously for every frame without a code — expected, and
          // surfacing it would flood the UI with noise.
        },
      );
    } catch (err) {
      setScanning(false);
      setError(
        err instanceof Error && /permission|NotAllowed/i.test(err.message)
          ? 'Camera access was blocked. Allow it in your browser settings, or point your phone camera at the code instead.'
          : 'Could not start the camera on this device.',
      );
    }
  }

  async function stop() {
    setScanning(false);
    await stopScanner();
  }

  return (
    <div>
      <div
        id={READER_ID}
        className="mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-md border border-rule bg-paper"
      />

      <div className="mt-5 space-y-3">
        {error ? <ErrorNote>{error}</ErrorNote> : null}

        {scanning ? (
          <Button variant="secondary" className="w-full" onClick={stop}>
            Stop scanning
          </Button>
        ) : (
          <Button size="lg" className="w-full" onClick={start}>
            Start camera
          </Button>
        )}

        <p className="text-center text-[13px] text-ink-3">
          On a phone, your normal camera app works too — just point it at the
          code on screen.
        </p>
      </div>
    </div>
  );
}

/**
 * Pull the token out of a scanned value.
 *
 * Accepts a full URL (what the QR actually encodes) or a bare token, so a code
 * generated against a different host — a laptop on the LAN scanning a code
 * pointing at `localhost`, say — still resolves against *this* origin.
 */
function extractToken(decoded: string): string | null {
  const match = decoded.match(/\/attend\/([A-Za-z0-9_-]+)/);
  if (match) return match[1];
  return /^[A-Za-z0-9_-]{20,}$/.test(decoded.trim()) ? decoded.trim() : null;
}
