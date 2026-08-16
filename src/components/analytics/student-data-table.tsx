'use client';

import { type ColumnDef } from '@tanstack/react-table';
import { AttendanceBar, Badge, EmptyState } from '@/components/ui';
import { DataTable } from '@/components/ui/data-table';
import type { StudentRow } from '@/server/analytics/attendance';

/**
 * The student league table, shared by the teacher and admin dashboard
 * sections.
 *
 * Split into its own Client Component rather than defined inline in the
 * (Server Component) dashboard page: TanStack `ColumnDef`s carry `cell`
 * render functions and `getRowId`, and functions cannot cross the server →
 * client boundary as props — React throws "Functions cannot be passed
 * directly to Client Components" at render time. The page passes plain,
 * serializable data in (`students`, `showClass`); the columns themselves are
 * built here, client-side, where closures are allowed.
 */
export function StudentDataTable({
  students,
  showClass,
}: {
  students: StudentRow[];
  showClass: boolean;
}) {
  if (students.length === 0) {
    return (
      <EmptyState
        title="Nothing to show"
        body="Student rows appear once attendance has been recorded."
      />
    );
  }

  const columns: ColumnDef<StudentRow>[] = [
    {
      accessorKey: 'rollNumber',
      header: 'Roll',
      cell: ({ row }) => (
        <span className="font-mono text-[12px] text-ink-3">
          {row.original.rollNumber}
        </span>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Student',
      cell: ({ row }) => (
        <span className="font-medium text-ink">{row.original.name}</span>
      ),
    },
    ...(showClass
      ? ([
          {
            accessorKey: 'classCode',
            header: 'Class',
            cell: ({ row }) => (
              <span className="font-mono text-[12px]">{row.original.classCode}</span>
            ),
          },
        ] as ColumnDef<StudentRow>[])
      : []),
    {
      id: 'attended',
      accessorFn: (row) => row.attended,
      header: 'Attended',
      cell: ({ row }) => (
        <span className="font-mono text-[12px] tabular-nums">
          {row.original.attended}/{row.original.total}
        </span>
      ),
    },
    {
      accessorKey: 'percent',
      header: 'Attendance',
      cell: ({ row }) => (
        <div className="flex items-center gap-2.5">
          <span
            className={`w-12 shrink-0 font-mono text-[12px] tabular-nums ${
              row.original.atRisk ? 'text-live' : 'text-ink-2'
            }`}
          >
            {row.original.percent.toFixed(1)}%
          </span>
          <AttendanceBar percent={row.original.percent} className="max-w-28 flex-1" />
        </div>
      ),
    },
    {
      id: 'status',
      accessorFn: (row) => (row.atRisk ? 0 : 1), // at-risk sorts first
      header: 'Status',
      cell: ({ row }) =>
        row.original.atRisk ? (
          <Badge tone="live">at risk</Badge>
        ) : (
          <Badge tone="good">ok</Badge>
        ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={students}
      getRowId={(row) => row.studentId}
      pageSize={10}
    />
  );
}
