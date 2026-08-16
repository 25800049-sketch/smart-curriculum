'use client';

import Link from 'next/link';
import { type ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui';
import { DataTable } from '@/components/ui/data-table';
import { formatDate } from '@/lib/utils';

export interface SessionHistoryRow {
  id: string;
  date: string;
  periodIndex: number;
  periodLabel: string;
  status: string;
  className: string;
  subjectCode: string;
  subjectName: string;
  markedCount: number;
  expectedCount: number;
}

/**
 * Client Component wrapper for the same reason `StudentDataTable` is one:
 * `ColumnDef`s carry `cell` render functions, which cannot be constructed in
 * the (Server Component) sessions page and passed down as props — only the
 * plain `recent` array can cross that boundary.
 */
export function SessionsHistoryTable({ sessions }: { sessions: SessionHistoryRow[] }) {
  const columns: ColumnDef<SessionHistoryRow>[] = [
    {
      accessorKey: 'date',
      header: 'Date',
      cell: ({ row }) => (
        <span className="font-mono text-[12px]">{formatDate(row.original.date)}</span>
      ),
    },
    {
      accessorKey: 'periodIndex',
      header: 'Period',
      cell: ({ row }) => (
        <span className="font-mono text-[12px]">P{row.original.periodIndex + 1}</span>
      ),
    },
    {
      accessorKey: 'subjectName',
      header: 'Subject',
      cell: ({ row }) => (
        <span className="font-medium text-ink">{row.original.subjectName}</span>
      ),
    },
    {
      accessorKey: 'className',
      header: 'Class',
      cell: ({ row }) => <span className="font-mono text-[12px]">{row.original.className}</span>,
    },
    {
      id: 'marked',
      accessorFn: (row) => row.markedCount,
      header: 'Marked',
      cell: ({ row }) => (
        <span className="font-mono text-[12px] tabular-nums">
          {row.original.markedCount}/{row.original.expectedCount}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <Badge tone={row.original.status === 'open' ? 'live' : 'neutral'}>
          {row.original.status}
        </Badge>
      ),
    },
    {
      id: 'view',
      header: '',
      enableSorting: false,
      cell: ({ row }) => (
        <Link
          href={`/attendance/sessions/${row.original.id}`}
          className="text-[13px] text-ink-2 underline-offset-4 hover:text-ink hover:underline"
        >
          View
        </Link>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={sessions}
      getRowId={(s) => s.id}
      pageSize={10}
    />
  );
}
