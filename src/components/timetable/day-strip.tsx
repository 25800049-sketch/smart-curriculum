import { toMinutes, formatTime } from '@/config/periods';
import type { DayCell } from '@/server/planner/free-periods';
import { cn } from '@/lib/utils';

/**
 * Today, as a single horizontal strip.
 *
 * This is the dashboard hero: one row of the period grid, with the current
 * period called out and the free periods washed in the accent. A student reads their whole
 * day — including where the gaps are — in one glance, without parsing a table.
 */
export function DayStrip({
  cells,
  now = new Date(),
  className,
}: {
  cells: readonly DayCell[];
  now?: Date;
  className?: string;
}) {
  const minutes = now.getHours() * 60 + now.getMinutes();

  return (
    <div className={cn('overflow-x-auto', className)}>
      <div className="flex min-w-max gap-1.5 px-5 py-5">
        {cells.map((cell) => {
          const start = toMinutes(cell.start);
          const end = toMinutes(cell.end);
          const isNow = minutes >= start && minutes < end;
          const isPast = minutes >= end;

          return (
            <div key={cell.periodIndex} className="w-[104px] shrink-0">
              <div className="mb-1 flex items-baseline justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-ink-4">
                  P{cell.periodIndex + 1}
                </span>
                {isNow ? (
                  <span className="font-mono text-[9px] font-semibold uppercase tracking-wider text-live">
                    now
                  </span>
                ) : null}
              </div>

              {cell.kind === 'free' ? (
                <div
                  className={cn(
                    'swipe flex h-[72px] flex-col justify-center rounded-xs px-2',
                    isNow && 'ring-2 ring-ink',
                    // Past periods fade rather than disappear: the day should
                    // still read as a whole, with the used part visibly spent.
                    isPast && 'opacity-45',
                  )}
                >
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-brand-deep">
                    Free
                  </span>
                  <span className="mt-0.5 font-mono text-[9px] tabular-nums text-brand-deep/70">
                    {formatTime(cell.start).replace(/ (AM|PM)/, '')}
                  </span>
                </div>
              ) : (
                <div
                  className={cn(
                    'flex h-[72px] flex-col justify-center rounded-xs border bg-paper px-2',
                    isNow ? 'border-ink ring-1 ring-ink' : 'border-rule-soft',
                    isPast && 'opacity-45',
                  )}
                >
                  <span className="truncate font-mono text-[11px] font-semibold text-ink">
                    {cell.subjectCode}
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-[10px] leading-tight text-ink-3">
                    {cell.subjectName}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
