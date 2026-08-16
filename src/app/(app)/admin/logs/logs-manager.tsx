'use client';

import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { type ColumnDef } from '@tanstack/react-table';
import { api, ApiClientError } from '@/lib/api-client';
import { Badge, Button, EmptyState, ErrorNote, type BadgeTone } from '@/components/ui';
import { DataTable } from '@/components/ui/data-table';
import { SelectField } from '@/components/ui/select-field';
import { formatClock, formatDate } from '@/lib/utils';
import type { AuditLogRow } from '@/server/audit/service';

const EVENT_META: Record<string, { label: string; tone: BadgeTone }> = {
  login_success: { label: 'Signed in', tone: 'good' },
  login_failed: { label: 'Sign-in failed', tone: 'warn' },
  logout: { label: 'Signed out', tone: 'neutral' },
  logout_all: { label: 'Signed out everywhere', tone: 'neutral' },
  token_refreshed: { label: 'Session refreshed', tone: 'neutral' },
  forgot_password: { label: 'Requested password reset', tone: 'neutral' },
  password_reset: { label: 'Password reset', tone: 'good' },
  password_changed: { label: 'Password changed', tone: 'good' },
  set_password: { label: 'Set password (invite)', tone: 'good' },
  person_created: { label: 'Added person', tone: 'good' },
  person_activated: { label: 'Reactivated account', tone: 'good' },
  person_deactivated: { label: 'Deactivated account', tone: 'warn' },
  class_created: { label: 'Created class', tone: 'good' },
  class_deleted: { label: 'Deleted class', tone: 'warn' },
  subject_created: { label: 'Created subject', tone: 'good' },
  subject_copied: { label: 'Copied subject', tone: 'good' },
  subject_deleted: { label: 'Deleted subject', tone: 'warn' },
  timetable_slot_set: { label: 'Set timetable slot', tone: 'neutral' },
  timetable_slot_cleared: { label: 'Cleared timetable slot', tone: 'neutral' },
  test_created: { label: 'Announced a test', tone: 'good' },
};

const EVENT_OPTIONS = [
  { value: '', label: 'All events' },
  ...Object.entries(EVENT_META).map(([value, meta]) => ({ value, label: meta.label })),
];

/**
 * The admin activity feed — auth events and every admin CRUD action, in one
 * list. Filtering is client-side over the initial 150-row fetch, same as
 * `PeopleManager`: fine at institution scale, and "Refresh" pulls the latest
 * 150 again rather than paging, since this is a recent-activity feed, not an
 * archive browser.
 */
export function LogsManager({ initialLogs }: { initialLogs: AuditLogRow[] }) {
  const [logs, setLogs] = useState(initialLogs);
  const [eventFilter, setEventFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setBusy(true);
    setError(null);
    try {
      const data = await api.get<{ logs: AuditLogRow[] }>('/api/admin/logs?limit=150');
      setLogs(data.logs);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not refresh');
    } finally {
      setBusy(false);
    }
  }

  const visible = eventFilter ? logs.filter((l) => l.event === eventFilter) : logs;

  const columns: ColumnDef<AuditLogRow>[] = [
    {
      accessorKey: 'createdAt',
      header: 'When',
      cell: ({ row }) => (
        <span className="whitespace-nowrap font-mono text-[12px] text-ink-2">
          {formatDate(row.original.createdAt)} · {formatClock(row.original.createdAt)}
        </span>
      ),
    },
    {
      accessorKey: 'event',
      header: 'Event',
      cell: ({ row }) => {
        const meta = EVENT_META[row.original.event] ?? {
          label: row.original.event,
          tone: 'neutral' as const,
        };
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      id: 'actor',
      accessorFn: (row) => row.actorName ?? row.actorEmail ?? '',
      header: 'Who',
      cell: ({ row }) => (
        <span>
          {row.original.actorName ? (
            <span className="font-medium text-ink">{row.original.actorName}</span>
          ) : (
            <span className="text-ink-4">Unknown</span>
          )}
          {row.original.actorEmail ? (
            <span className="ml-2 font-mono text-[11px] text-ink-3">
              {row.original.actorEmail}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: 'details',
      header: 'Details',
      cell: ({ row }) => <MetadataSummary metadata={row.original.metadata} />,
    },
    {
      accessorKey: 'ipAddress',
      header: 'IP',
      cell: ({ row }) => (
        <span className="font-mono text-[11px] text-ink-4">
          {row.original.ipAddress ?? '—'}
        </span>
      ),
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-rule px-5 py-3">
        <SelectField
          className="w-56"
          aria-label="Filter by event"
          value={eventFilter}
          onValueChange={setEventFilter}
          options={EVENT_OPTIONS}
        />
        <Button size="sm" variant="secondary" onClick={refresh} loading={busy}>
          <RefreshCw className="size-3.5" />
          Refresh
        </Button>
      </div>

      {error ? (
        <div className="px-5 py-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          title="No activity yet"
          body="Actions taken across the app will show up here as they happen."
        />
      ) : (
        <DataTable columns={columns} data={visible} getRowId={(l) => l.id} pageSize={20} />
      )}
    </div>
  );
}

function MetadataSummary({ metadata }: { metadata: Record<string, unknown> | null }) {
  if (!metadata) return <span className="text-ink-4">—</span>;
  const entries = Object.entries(metadata).filter(
    ([, v]) => v !== null && v !== undefined && v !== '',
  );
  if (!entries.length) return <span className="text-ink-4">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {entries.slice(0, 4).map(([k, v]) => (
        <span
          key={k}
          className="rounded-xs bg-rule-soft px-1.5 py-0.5 font-mono text-[10.5px] text-ink-3"
        >
          {k}: {String(v)}
        </span>
      ))}
    </div>
  );
}
