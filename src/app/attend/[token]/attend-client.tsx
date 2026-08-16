'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, TriangleAlert, X } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatClock } from '@/lib/utils';

interface MarkResult {
  status: 'present' | 'late' | 'absent' | 'excused';
  alreadyMarked: boolean;
  subjectName: string;
  subjectCode: string;
  className: string;
  periodLabel: string;
  markedAt: string;
}

type State =
  | { phase: 'marking' }
  | { phase: 'done'; result: MarkResult }
  | { phase: 'failed'; message: string; code?: string };

/**
 * Marks attendance the instant the page loads.
 *
 * No confirm button by design. The student has already performed the deliberate
 * act — they pointed a camera at a specific code in a specific room — so asking
 * them to tap again adds a step during the ~10 seconds the token is alive, and
 * a token that expires between render and tap produces a failure that feels
 * arbitrary.
 *
 * The `ranRef` guard matters in development: React's Strict Mode intentionally
 * double-invokes effects, which would fire two marks. The second is harmless
 * (the unique index makes it idempotent) but it would show the student
 * "already marked" on their very first scan, which reads as a bug.
 */
export function AttendClient({
  token,
  studentName,
}: {
  token: string;
  studentName: string;
}) {
  const [state, setState] = useState<State>({ phase: 'marking' });
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    api
      .post<MarkResult>('/api/attendance/mark', { token })
      .then((result) => setState({ phase: 'done', result }))
      .catch((err) =>
        setState({
          phase: 'failed',
          message:
            err instanceof ApiClientError
              ? err.message
              : 'Could not reach the server. Check your connection.',
          code: err instanceof ApiClientError ? err.code : undefined,
        }),
      );
  }, [token]);

  if (state.phase === 'marking') {
    return (
      <div className="text-center">
        <div className="mx-auto size-14 animate-spin rounded-full border-2 border-rule border-t-ink" />
        <p className="eyebrow mt-5">Marking you present</p>
      </div>
    );
  }

  if (state.phase === 'failed') {
    const expired = state.code === 'EXPIRED';

    return (
      <div>
        <div className="grid size-14 place-items-center rounded-full bg-live-wash">
          {expired ? (
            <TriangleAlert className="size-6 text-live" strokeWidth={2} />
          ) : (
            <X className="size-6 text-live" strokeWidth={2.5} />
          )}
        </div>

        <h1 className="mt-5 text-2xl font-extrabold tracking-[-0.02em] text-ink">
          {expired ? 'That code has changed' : 'Not marked'}
        </h1>
        <p className="mt-2 text-sm text-ink-3">{state.message}</p>

        {expired ? (
          <p className="mt-4 rounded-sm border border-rule bg-chalk px-3 py-2.5 text-[13px] text-ink-2">
            The code on screen refreshes every 10 seconds so it can&apos;t be
            shared. Point your camera at it again — it takes one more second.
          </p>
        ) : null}

        <Link
          href="/dashboard"
          className="mt-6 inline-block text-[13px] text-ink-3 underline underline-offset-4 hover:text-ink"
        >
          Go to your dashboard
        </Link>
      </div>
    );
  }

  const { result } = state;
  const late = result.status === 'late';

  return (
    <div>
      <div
        className={`grid size-14 place-items-center rounded-full ${
          late ? 'bg-warn-wash' : 'bg-good-wash'
        }`}
      >
        <Check
          className={`size-7 ${late ? 'text-warn' : 'text-good'}`}
          strokeWidth={2.5}
        />
      </div>

      <h1 className="mt-5 text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
        {result.alreadyMarked
          ? 'Already marked'
          : late
            ? `Marked late, ${studentName}`
            : `You're in, ${studentName}`}
      </h1>

      <p className="mt-2 text-sm text-ink-3">
        {result.alreadyMarked
          ? 'You were already on the register for this period. Nothing more to do.'
          : late
            ? 'Recorded as late. It still counts towards your attendance.'
            : 'Your attendance for this period is recorded.'}
      </p>

      <dl className="mt-6 divide-y divide-rule-soft rounded-md border border-rule bg-chalk">
        <Row label="Subject" value={`${result.subjectName} (${result.subjectCode})`} />
        <Row label="Class" value={result.className} />
        <Row label="Period" value={result.periodLabel} />
        <Row label="Marked at" value={formatClock(result.markedAt)} />
      </dl>

      <Link
        href="/planner"
        className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-sm border border-rule bg-chalk text-sm font-medium text-ink transition-colors hover:border-ink-3"
      >
        What&apos;s next today
      </Link>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-2.5">
      <dt className="eyebrow">{label}</dt>
      <dd className="text-right text-[13px] font-medium text-ink">{value}</dd>
    </div>
  );
}
