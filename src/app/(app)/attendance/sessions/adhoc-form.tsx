'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiClientError } from '@/lib/api-client';
import { Button, ErrorNote, Field } from '@/components/ui';
import { SelectField } from '@/components/ui/select-field';
import { formatTime } from '@/config/periods';

interface SubjectOption {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  classId: string;
  classCode: string;
}

interface PeriodOption {
  index: number;
  label: string;
  start: string;
  end: string;
}

/**
 * Start a session for a period that isn't on today's timetable.
 *
 * The timetable is the normal path, but it can't be the only one: make-up
 * classes, extra revision sessions, and a substitute covering a colleague all
 * happen off-grid. (It also means a demo works on a weekend, when no period is
 * scheduled at all.)
 *
 * The teacher still can only pick from subjects they actually teach, and the
 * server re-checks ownership in `openSession` — this form narrows the choices,
 * it doesn't grant anything.
 */
export function AdHocSessionForm({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [options, setOptions] = useState<{
    subjects: SubjectOption[];
    periods: PeriodOption[];
  } | null>(null);
  const [subjectId, setSubjectId] = useState('');
  const [periodIndex, setPeriodIndex] = useState('0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Mount-time fetch of the teacher's own subjects. State is set inside a
    // promise callback, after the render has committed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    api
      .get<{ subjects: SubjectOption[]; periods: PeriodOption[] }>(
        '/api/attendance/my-subjects',
      )
      .then((data) => {
        setOptions(data);
        setSubjectId(data.subjects[0]?.subjectId ?? '');
      })
      .catch((err) =>
        setError(
          err instanceof ApiClientError ? err.message : 'Could not load subjects',
        ),
      );
  }, []);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    const subject = options?.subjects.find((s) => s.subjectId === subjectId);
    if (!subject) return;

    setBusy(true);
    setError(null);
    try {
      const { id } = await api.post<{ id: string }>('/api/attendance/sessions', {
        classId: subject.classId,
        subjectId: subject.subjectId,
        periodIndex: Number(periodIndex),
      });
      router.push(`/attendance/sessions/${id}`);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Could not start the session',
      );
      setBusy(false);
    }
  }

  if (error && !options) {
    return (
      <div className={compact ? 'px-5 py-4' : 'p-5'}>
        <ErrorNote>{error}</ErrorNote>
      </div>
    );
  }

  if (!options) {
    return (
      <div className={compact ? 'px-5 py-4' : 'p-5'}>
        <div className="h-10 animate-pulse rounded-sm bg-rule-soft" />
      </div>
    );
  }

  if (options.subjects.length === 0) {
    return (
      <p className="px-5 py-4 text-sm text-ink-3">
        You aren&apos;t assigned to any subjects yet. An administrator needs to
        add you as the teacher of a subject first.
      </p>
    );
  }

  return (
    <form
      onSubmit={start}
      className={compact ? 'space-y-3 px-5 py-4' : 'space-y-3 p-5'}
    >
      {error ? <ErrorNote>{error}</ErrorNote> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Subject">
          <SelectField
            value={subjectId}
            onValueChange={setSubjectId}
            options={options.subjects.map((s) => ({
              value: s.subjectId,
              label: `${s.subjectCode} · ${s.subjectName} — ${s.classCode}`,
            }))}
          />
        </Field>

        <Field label="Period">
          <SelectField
            value={periodIndex}
            onValueChange={setPeriodIndex}
            options={options.periods.map((p) => ({
              value: String(p.index),
              label: `${p.label} · ${formatTime(p.start)}–${formatTime(p.end)}`,
            }))}
          />
        </Field>
      </div>

      <Button type="submit" loading={busy}>
        Start session
      </Button>
    </form>
  );
}
