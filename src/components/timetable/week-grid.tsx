import { DAY_SHORT, formatTime } from '@/config/periods';
import type { WeekTimetable } from '@/server/planner/timetable';
import { cn, formatDuration } from '@/lib/utils';

/**
 * The weekly period grid — the app's signature object.
 *
 * Free cells are washed in the accent with a solid left rule. That is the whole
 * thesis rendered directly: the blanks are not an absence of information, they
 * are the opportunity the planner acts on.
 *
 * Rendered as a real CSS grid rather than a `<table>` because the days scroll
 * horizontally on a phone as one unit, and a table's column widths fight that.
 */
export function WeekGrid({
  week,
  highlightDay,
}: {
  week: WeekTimetable;
  /** JS day index to outline — normally today. */
  highlightDay?: number;
}) {
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[720px] p-5">
        {/* Period header: times, in the register of a printed timetable */}
        <div
          className="grid gap-1.5"
          style={{
            gridTemplateColumns: `3.25rem repeat(${week.periods.length}, minmax(0, 1fr))`,
          }}
        >
          <div />
          {week.periods.map((period) => (
            <div key={period.index} className="pb-1.5 text-center">
              <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-ink-3">
                P{period.index + 1}
              </div>
              <div className="font-mono text-[10px] tabular-nums text-ink-4">
                {formatTime(period.start).replace(/ (AM|PM)/, '')}
              </div>
            </div>
          ))}

          {week.days.map((day) => (
            <DayRow
              key={day.dayOfWeek}
              day={day}
              periodCount={week.periods.length}
              highlighted={day.dayOfWeek === highlightDay}
            />
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule-soft pt-4">
          <span className="flex items-center gap-2 text-[13px] text-ink-3">
            <span className="swipe inline-block rounded-xs px-1.5 font-mono text-[10px] text-brand-deep">
              FREE
            </span>
            {formatDuration(week.totalFreeMinutes)} free this week
          </span>
          <span className="flex items-center gap-2 text-[13px] text-ink-3">
            <span className="inline-block h-4 w-6 rounded-xs border border-rule-soft bg-paper" />
            {week.totalClasses} scheduled periods
          </span>
        </div>
      </div>
    </div>
  );
}

function DayRow({
  day,
  periodCount,
  highlighted,
}: {
  day: WeekTimetable['days'][number];
  periodCount: number;
  highlighted: boolean;
}) {
  return (
    <>
      <div
        className={cn(
          'flex items-center font-mono text-[10px] font-medium uppercase tracking-wider',
          highlighted ? 'text-ink' : 'text-ink-4',
        )}
      >
        {DAY_SHORT[day.dayOfWeek]}
      </div>

      {day.cells.slice(0, periodCount).map((cell) =>
        cell.kind === 'free' ? (
          <div
            key={cell.periodIndex}
            className={cn(
              'swipe grid h-14 place-items-center rounded-xs',
              highlighted && 'ring-1 ring-ink/15',
            )}
          >
            <span className="font-mono text-[9px] uppercase tracking-wider text-brand-deep">
              free
            </span>
          </div>
        ) : (
          <div
            key={cell.periodIndex}
            title={`${cell.subjectName}${cell.room ? ` · ${cell.room}` : ''}`}
            className={cn(
              'flex h-14 flex-col justify-center rounded-xs border bg-paper px-1.5',
              highlighted ? 'border-ink/25' : 'border-rule-soft',
            )}
          >
            <span className="truncate font-mono text-[11px] font-semibold text-ink">
              {cell.subjectCode}
            </span>
            <span className="truncate text-[10px] leading-tight text-ink-3">
              {cell.teacherName}
            </span>
            {cell.room ? (
              <span className="truncate font-mono text-[9px] text-ink-4">
                {cell.room}
              </span>
            ) : null}
          </div>
        ),
      )}
    </>
  );
}
