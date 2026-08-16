'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiClientError } from '@/lib/api-client';
import { Button } from '@/components/ui';

/**
 * Closing is irreversible in effect — it writes an `absent` row for everyone who
 * hasn't scanned — so it asks first. The confirmation states the consequence in
 * numbers rather than saying "are you sure", which nobody reads.
 */
export function CloseSessionButton({ sessionId }: { sessionId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function close() {
    setBusy(true);
    setError(null);
    try {
      await api.post(`/api/attendance/sessions/${sessionId}/close`);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not close');
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <Button variant="secondary" onClick={() => setConfirming(true)}>
        Close session
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {error ? <span className="text-[13px] text-live">{error}</span> : null}
      <span className="text-[13px] text-ink-3">
        Everyone unmarked becomes absent.
      </span>
      <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>
        Cancel
      </Button>
      <Button variant="danger" onClick={close} loading={busy}>
        Close it
      </Button>
    </div>
  );
}
