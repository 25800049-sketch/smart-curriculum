'use client';

import { type ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui';
import { DataTable } from '@/components/ui/data-table';
import { formatClock, formatDate } from '@/lib/utils';
import type { RecordRow } from '@/server/analytics/attendance';

type BadgeTone = 'good' | 'warn' | 'neutral' | 'live';

function toneFor(status: string): BadgeTone {
  if (status === 'present') return 'good';
  if (status === 'late') return 'warn';
  if (status === 'excused') return 'neutral';
  return 'live';
}

/**
 * A student's personal attendance history.
 *
 * Client Component for the same reason every other table extraction in this
 * app is: `ColumnDef` cell renderers are functions, and functions can't cross
 * the server → client prop boundary from the (Server Component) page.
 */
export function AttendanceRecordsTable({ records }: { records: RecordRow[] }) {
  const columns: ColumnDef<RecordRow>[] = [
    {
      accessorKey: 'date',
      header: 'Date',
      cell: ({ row }) => (
        <span className="font-mono text-[12px]">{formatDate(row.original.date)}</span>
      ),
    },
    {
      accessorKey: 'subjectName',
      header: 'Subject',
      cell: ({ row }) => (
        <span>
          <span className="font-mono text-[11px] text-ink-3">
            {row.original.subjectCode}
          </span>
          <span className="ml-2 text-ink">{row.original.subjectName}</span>
        </span>
      ),
    },
    {
      accessorKey: 'markedAt',
      header: 'Marked',
      cell: ({ row }) => (
        <span className="font-mono text-[12px]">
          {row.original.markedAt ? formatClock(row.original.markedAt) : '—'}
        </span>
      ),
    },
    {
      accessorKey: 'method',
      header: 'How',
      cell: ({ row }) => (
        <span className="font-mono text-[11px] uppercase text-ink-4">
          {row.original.method}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <Badge tone={toneFor(row.original.status)}>{row.original.status}</Badge>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={records}
      getRowId={(r, index) => `${r.date}-${r.subjectCode}-${index}`}
      pageSize={10}
    />
  );
}
