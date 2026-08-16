'use client';

import { useState } from 'react';
import { type ColumnDef } from '@tanstack/react-table';
import { api, ApiClientError } from '@/lib/api-client';
import { Badge, Button, EmptyState, ErrorNote, Field, Input } from '@/components/ui';
import { DataTable } from '@/components/ui/data-table';
import { SelectField } from '@/components/ui/select-field';
import { formatClock, formatDate } from '@/lib/utils';
import type { CreateTestResult, TeacherSubjectOption, TestRow } from '@/server/tests/service';

/**
 * Teacher and student share this component because they share the same data
 * shape (`TestRow`) — only the presence of the announce form and the
 * "Notified" column differ, so one file with an `isTeacher` branch stays
 * simpler than two components that would otherwise duplicate the table.
 */
export function TestsManager({
  initialTests,
  subjects,
  isTeacher,
}: {
  initialTests: TestRow[];
  subjects: TeacherSubjectOption[];
  isTeacher: boolean;
}) {
  const [tests, setTests] = useState(initialTests);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    try {
      setTests(await api.get<TestRow[]>('/api/tests'));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not reload');
    }
  }

  const columns: ColumnDef<TestRow>[] = [
    {
      accessorKey: 'testDate',
      header: 'When',
      cell: ({ row }) => (
        <span className="whitespace-nowrap font-mono text-[12px] text-ink-2">
          {formatDate(row.original.testDate)} · {formatClock(row.original.testDate)}
        </span>
      ),
    },
    {
      id: 'subject',
      accessorFn: (row) => `${row.subjectCode} ${row.subjectName}`,
      header: 'Subject',
      cell: ({ row }) => (
        <span>
          <span className="font-mono text-[11px] text-ink-3">
            {row.original.subjectCode}
          </span>
          <span className="ml-2 text-ink">{row.original.subjectName}</span>
          <span className="ml-2 text-ink-4">· {row.original.classCode}</span>
        </span>
      ),
    },
    {
      accessorKey: 'title',
      header: 'Test',
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-ink">{row.original.title}</p>
          {row.original.description ? (
            <p className="mt-0.5 max-w-sm text-[12.5px] text-ink-3">
              {row.original.description}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      id: 'meta',
      header: 'Details',
      cell: ({ row }) => (
        <span className="font-mono text-[11px] text-ink-3">
          {row.original.durationMinutes ? `${row.original.durationMinutes}m` : '—'}
          {' · '}
          {row.original.maxMarks ? `${row.original.maxMarks} marks` : 'No marks set'}
        </span>
      ),
    },
  ];

  if (isTeacher) {
    columns.push({
      id: 'notified',
      header: 'Notified',
      cell: ({ row }) => (
        <Badge
          tone={
            row.original.emailsSent === row.original.studentCount ? 'good' : 'warn'
          }
        >
          {row.original.emailsSent}/{row.original.studentCount}
        </Badge>
      ),
    });
  }

  return (
    <div>
      {isTeacher ? <CreateTestForm subjects={subjects} onCreated={reload} /> : null}

      {error ? (
        <div className="px-5 py-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      ) : null}

      {tests.length === 0 ? (
        <EmptyState
          title="No tests yet"
          body={
            isTeacher
              ? 'Once you announce a test, it will show up here with how many students were emailed.'
              : "Nothing scheduled right now — you'll get an email the moment a teacher announces one."
          }
        />
      ) : (
        <DataTable columns={columns} data={tests} getRowId={(t) => t.id} pageSize={15} />
      )}
    </div>
  );
}

function CreateTestForm({
  subjects,
  onCreated,
}: {
  subjects: TeacherSubjectOption[];
  onCreated: () => void;
}) {
  const [subjectId, setSubjectId] = useState(subjects[0]?.subjectId ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [testDate, setTestDate] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('');
  const [maxMarks, setMaxMarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreateTestResult | null>(null);

  if (subjects.length === 0) {
    return (
      <p className="border-b border-rule px-5 py-4 text-sm text-ink-3">
        You aren&apos;t assigned to any subjects yet. An administrator needs to
        add you as the teacher of a subject first.
      </p>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const data = await api.post<CreateTestResult>('/api/tests', {
        subjectId,
        title,
        description: description.trim() || null,
        testDate: testDate ? new Date(testDate).toISOString() : '',
        durationMinutes: durationMinutes ? Number(durationMinutes) : null,
        maxMarks: maxMarks ? Number(maxMarks) : null,
      });
      setResult(data);
      setTitle('');
      setDescription('');
      setTestDate('');
      setDurationMinutes('');
      setMaxMarks('');
      onCreated();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not announce the test');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-b border-rule px-5 py-4">
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {result ? (
        <p className="rounded-sm border border-good/30 bg-good-wash px-3 py-2 text-[13px] text-good">
          Announced — {result.emailsSent}/{result.studentCount} students emailed.
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Subject">
          <SelectField
            value={subjectId}
            onValueChange={setSubjectId}
            options={subjects.map((s) => ({
              value: s.subjectId,
              label: `${s.subjectCode} · ${s.subjectName} — ${s.classCode}`,
            }))}
          />
        </Field>
        <Field label="Test title">
          <Input
            required
            placeholder="Unit test 2 — Chapter 4"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
      </div>

      <Field label="Description" hint="Optional — syllabus, instructions, what to bring.">
        <Input value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Date & time">
          <Input
            type="datetime-local"
            required
            value={testDate}
            onChange={(e) => setTestDate(e.target.value)}
          />
        </Field>
        <Field label="Duration (minutes)" hint="Optional">
          <Input
            type="number"
            min={1}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
          />
        </Field>
        <Field label="Max marks" hint="Optional">
          <Input
            type="number"
            min={1}
            value={maxMarks}
            onChange={(e) => setMaxMarks(e.target.value)}
          />
        </Field>
      </div>

      <Button type="submit" loading={busy}>
        Announce test — email the class
      </Button>
    </form>
  );
}
