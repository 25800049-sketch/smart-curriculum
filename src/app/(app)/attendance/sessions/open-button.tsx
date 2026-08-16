'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiClientError } from '@/lib/api-client';
import { Button } from '@/components/ui';

/**
 * Opens a session for one timetabled period and goes straight to the live
 * screen — a teacher tapping this is already standing in front of the class, so
 * an intermediate confirmation would only be in the way.
 */
export function OpenSessionButton({
  classId,
  subjectId,
  periodIndex,
}: {
  classId: string;
  subjectId: string;
  periodIndex: number;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function open() {
    setBusy(true);
    setError(null);
    try {
      const { id } = await api.post<{ id: string }>('/api/attendance/sessions', {
        classId,
        subjectId,
        periodIndex,
      });
      router.push(`/attendance/sessions/${id}`);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Could not start the session',
      );
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {error ? <span className="text-[13px] text-live">{error}</span> : null}
      <Button size="sm" onClick={open} loading={busy}>
        Take attendance
      </Button>
    </div>
  );
}
