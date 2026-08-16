'use client';

import * as React from 'react';
import {
  type ColumnDef,
  type SortingState,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

/**
 * The app's one data table, built on shadcn's `Table` primitive + TanStack
 * Table — every list screen in the app (People, Classes, Subjects, Sessions,
 * Analytics, the live roster) renders through this rather than a hand-rolled
 * `<table>`, so sorting and pagination behave identically everywhere instead
 * of being reinvented per screen.
 *
 * Deliberately narrow scope: sorting and pagination, nothing else. Row
 * *filtering* (search boxes, role dropdowns) stays with each screen and is
 * applied before the data reaches this component — those filters are already
 * bound to page-specific state (search text, a role `SelectField`), and
 * duplicating that as TanStack's column-filter API would be two systems doing
 * the same job. This component receives already-filtered rows and only
 * decides how to sort and page through them.
 */
export interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  /**
   * Stable row identity — required wherever rows can re-order or stream in
   * live (the attendance roster), so React reconciles by identity rather than
   * position and animations/selection don't jump to the wrong row. The index
   * argument exists for data with no natural unique field of its own (a
   * student's attendance history has no row id) — synthesize one from
   * position plus content, as `AttendanceRecordsTable` does.
   */
  getRowId?: (row: TData, index: number) => string;
  /** 0 disables pagination — every row renders in one page. */
  pageSize?: number;
  /** Applied per-row, e.g. to animate a just-arrived roster entry. */
  rowClassName?: (row: TData) => string | undefined;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  getRowId,
  pageSize = 0,
  rowClassName,
}: DataTableProps<TData, TValue>) {
  const [sorting, setSorting] = React.useState<SortingState>([]);

  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    ...(pageSize > 0
      ? {
          getPaginationRowModel: getPaginationRowModel(),
          initialState: { pagination: { pageSize } },
        }
      : {}),
  });

  const rows = table.getRowModel().rows;
  const paginated = pageSize > 0 && table.getPageCount() > 1;

  return (
    <div>
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} className="border-rule hover:bg-transparent">
              {headerGroup.headers.map((header) => {
                const sortable = header.column.getCanSort();
                const sorted = header.column.getIsSorted();

                return (
                  <TableHead
                    key={header.id}
                    className="h-auto whitespace-nowrap border-b border-rule px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-ink-3"
                  >
                    {header.isPlaceholder ? null : sortable ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex items-center gap-1 text-inherit transition-colors hover:text-ink"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {sorted === 'asc' ? (
                          <ArrowUp className="size-3" strokeWidth={2} />
                        ) : sorted === 'desc' ? (
                          <ArrowDown className="size-3" strokeWidth={2} />
                        ) : (
                          <ArrowUpDown className="size-3 text-ink-4" strokeWidth={2} />
                        )}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              key={row.id}
              className={cn(
                'border-rule-soft hover:bg-rule-soft/60',
                rowClassName?.(row.original),
              )}
            >
              {row.getVisibleCells().map((cell) => (
                <TableCell
                  key={cell.id}
                  className="whitespace-normal px-4 py-2.5 text-[13.5px] text-ink-2"
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {paginated ? (
        <div className="flex items-center justify-between border-t border-rule px-4 py-2.5">
          <span className="font-mono text-[11px] text-ink-3">
            {table.getState().pagination.pageIndex * pageSize + 1}
            {'–'}
            {Math.min(
              (table.getState().pagination.pageIndex + 1) * pageSize,
              data.length,
            )}{' '}
            of {data.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              aria-label="Previous page"
              className="grid size-7 place-items-center rounded-sm border border-rule text-ink-2 transition-colors hover:border-ink-3 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" strokeWidth={1.75} />
            </button>
            <span className="px-1 font-mono text-[11px] text-ink-3">
              {table.getState().pagination.pageIndex + 1} / {table.getPageCount()}
            </span>
            <button
              type="button"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              aria-label="Next page"
              className="grid size-7 place-items-center rounded-sm border border-rule text-ink-2 transition-colors hover:border-ink-3 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="size-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
