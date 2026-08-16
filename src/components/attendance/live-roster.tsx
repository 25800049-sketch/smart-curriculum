'use client';

import { useEffect, useRef, useState } from 'react';
import { type ColumnDef } from '@tanstack/react-table';
import { api } from '@/lib/api-client';
import { Badge } from '@/components/ui';
import { DataTable } from '@/components/ui/data-table';
import { SelectField, type SelectFieldOption } from '@/components/ui/select-field';
import { cn, formatClock } from '@/lib/utils';
import type { AttendanceStatus } from '@/lib/types';

const STATUS_OPTIONS: SelectFieldOption[] = [
  { value: 'present', label: 'Present' },
  { value: 'late', label: 'Late' },
  { value: 'absent', label: 'Absent' },
  { value: 'excused', label: 'Excused' },
];

export interface RosterEntry {
  studentId: string;
  name: string;
  rollNumber: string;
  status: AttendanceStatus | null;
  markedAt: string | null;
  method: string | null;
}

/**
 * The teacher's live register, fed by Server-Sent Events.
 *
 * `EventSource` is used rather than a polling `setInterval`: it reconnects by
 * itself if the network drops, and it carries our cookies automatically because
 * it is plain HTTP — so the stream inherits the same auth as every other route
 * with no extra token plumbing.
 *
 * Rows that arrive after the first frame animate in. That is not decoration:
 * the whole point of a live roster is that the teacher can watch the room fill
 * up, so an arrival needs to be visible from the front of the class.
 */
export function LiveRoster({
  sessionId,
  initialRoster,
  canOverride,
  sessionOpen,
}: {
  sessionId: string;
  initialRoster: RosterEntry[];
  canOverride: boolean;
  sessionOpen: boolean;
}) {
  const [roster, setRoster] = useState<RosterEntry[]>(initialRoster);
  const [connected, setConnected] = useState(false);
  /**
   * Which students arrived *after* this page loaded — they get the entry
   * animation. Held in state, not a ref: it is read during render, and a ref
   * read during render can differ between a render and its commit under
   * concurrent React, producing inconsistent output.
   */
  const [arrived, setArrived] = useState<Set<string>>(() => new Set());
  const seededRef = useRef(false);

  useEffect(() => {
    if (!sessionOpen) return;

    const source = new EventSource(
      `/api/attendance/sessions/${sessionId}/stream`,
    );

    source.addEventListener('open', () => setConnected(true));

    source.addEventListener('roster', (event) => {
      const data = JSON.parse((event as MessageEvent).data) as {
        roster: RosterEntry[];
      };

      setRoster((previous) => {
        // Everyone already marked when the page loaded is "seeded", not
        // "arrived" — otherwise the whole class would animate on first paint
        // and the effect would mean nothing.
        if (!seededRef.current) {
          seededRef.current = true;
        } else {
          const before = new Set(
            previous.filter((r) => r.status).map((r) => r.studentId),
          );
          const fresh = data.roster
            .filter((e) => e.status && !before.has(e.studentId))
            .map((e) => e.studentId);

          if (fresh.length > 0) {
            setArrived((prev) => new Set([...prev, ...fresh]));
          }
        }
        return data.roster;
      });
      setConnected(true);
    });

    source.addEventListener('error', () => setConnected(false));

    return () => source.close();
  }, [sessionId, sessionOpen]);

  const marked = roster.filter(
    (r) => r.status === 'present' || r.status === 'late',
  ).length;
  const percent = roster.length ? Math.round((marked / roster.length) * 100) : 0;

  const columns: ColumnDef<RosterEntry>[] = [
    {
      accessorKey: 'rollNumber',
      header: 'Roll',
      cell: ({ row }) => (
        <span className="font-mono text-[12px] text-ink-3">{row.original.rollNumber}</span>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Student',
      cell: ({ row }) => (
        <span className="font-medium text-ink">{row.original.name}</span>
      ),
    },
    {
      accessorKey: 'markedAt',
      header: 'Marked',
      cell: ({ row }) => (
        <span className="font-mono text-[12px] text-ink-3">
          {row.original.markedAt ? formatClock(row.original.markedAt) : '—'}
        </span>
      ),
    },
    {
      // Waiting sorts after everyone marked, without inventing a fake status.
      id: 'status',
      accessorFn: (row) => row.status ?? 'zzz',
      header: 'Status',
      cell: ({ row }) => (
        <StatusBadge status={row.original.status} method={row.original.method} />
      ),
    },
    ...(canOverride
      ? ([
          {
            id: 'override',
            header: 'Override',
            enableSorting: false,
            cell: ({ row }) => (
              <SelectField
                aria-label={`Set attendance for ${row.original.name}`}
                className="h-8 text-[13px]"
                placeholder="Set…"
                value={row.original.status ?? ''}
                onValueChange={(v) => override(row.original.studentId, v as AttendanceStatus)}
                options={STATUS_OPTIONS}
              />
            ),
          },
        ] as ColumnDef<RosterEntry>[])
      : []),
  ];

  async function override(studentId: string, status: AttendanceStatus) {
    // Optimistic: the teacher is standing in front of the class and needs the
    // change reflected instantly. The SSE frame that follows is authoritative
    // and will correct this if the write failed.
    setRoster((prev) =>
      prev.map((r) =>
        r.studentId === studentId
          ? { ...r, status, method: 'manual', markedAt: new Date().toISOString() }
          : r,
      ),
    );
    try {
      await api.post(`/api/attendance/sessions/${sessionId}/override`, {
        studentId,
        status,
      });
    } catch {
      // The next stream frame restores the true value.
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-4">
        <div className="flex items-baseline gap-2.5">
          <span className="font-mono text-2xl font-medium tabular-nums text-ink">
            {marked}
            <span className="text-ink-4">/{roster.length}</span>
          </span>
          <span className="eyebrow">marked</span>
        </div>

        <div className="flex items-center gap-2">
          {sessionOpen ? (
            <span className="flex items-center gap-1.5">
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  connected ? 'bg-good live-dot' : 'bg-warn',
                )}
              />
              <span className="font-mono text-[11px] uppercase tracking-widest text-ink-3">
                {connected ? 'Live' : 'Reconnecting'}
              </span>
            </span>
          ) : (
            <Badge tone="neutral">Closed</Badge>
          )}
        </div>
      </div>

      <div className="h-1 w-full bg-rule-soft">
        <div
          className="h-full bg-free transition-[width] duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>

      <DataTable
        columns={columns}
        data={roster}
        getRowId={(r) => r.studentId}
        rowClassName={(r) => (arrived.has(r.studentId) ? 'row-in' : undefined)}
      />
    </div>
  );
}

function StatusBadge({
  status,
  method,
}: {
  status: AttendanceStatus | null;
  method: string | null;
}) {
  if (!status) return <span className="text-[13px] text-ink-4">Waiting</span>;

  const tone =
    status === 'present'
      ? 'good'
      : status === 'late'
        ? 'warn'
        : status === 'excused'
          ? 'neutral'
          : 'live';

  return (
    <span className="flex items-center gap-1.5">
      <Badge tone={tone}>{status}</Badge>
      {method === 'manual' ? (
        <span
          title="Set by hand"
          className="font-mono text-[10px] text-ink-4"
        >
          man
        </span>
      ) : null}
    </span>
  );
}
