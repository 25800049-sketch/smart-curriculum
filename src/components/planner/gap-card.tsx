import { Badge, Card } from '@/components/ui';
import { formatDuration, formatDueDate } from '@/lib/utils';
import type { PlannedGap } from '@/server/planner/suggest';
import { cn } from '@/lib/utils';

/**
 * One free period (or a merged run of them) and what to do with it.
 *
 * Every suggestion shows its **reason**. That is the difference between a
 * planner a student trusts and one they scroll past: "because CS303 is your
 * weakest subject at 61%" is arguable and therefore actionable, whereas an
 * unexplained ranking is just noise with a number attached.
 */
export function GapCard({ gap }: { gap: PlannedGap }) {
  return (
    <Card className={cn(gap.active && 'border-ink')}>
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-rule px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="swipe rounded-xs px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-brand-deep">
              Free
            </span>
            <span className="font-mono text-sm font-medium tabular-nums text-ink">
              {gap.startLabel} – {gap.endLabel}
            </span>
          </div>
          <p className="eyebrow mt-1.5">
            {gap.periodCount === 1
              ? `Period ${gap.startPeriod + 1}`
              : `Periods ${gap.startPeriod + 1}–${gap.endPeriod + 1}`}{' '}
            · {formatDuration(gap.durationMinutes)}
          </p>
        </div>

        {gap.active ? (
          <Badge tone="live">
            <span className="size-1.5 rounded-full bg-live live-dot" />
            Now
          </Badge>
        ) : null}
      </div>

      {gap.suggestions.length === 0 ? (
        <p className="px-5 py-5 text-sm text-ink-3">
          Nothing outstanding for this slot. Add a task below and it&apos;ll be
          scheduled here.
        </p>
      ) : (
        <ol className="divide-y divide-rule-soft">
          {gap.suggestions.map((s, i) => (
            <li key={s.taskId} className="flex gap-3.5 px-5 py-4">
              {/* Numbered because the ranking is real information — this is the
                  order to do them in, not a decorative list marker. */}
              <span className="mt-0.5 font-mono text-[11px] font-medium text-ink-4">
                {String(i + 1).padStart(2, '0')}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="text-sm font-semibold text-ink">{s.title}</span>
                  {s.subjectCode ? (
                    <span className="font-mono text-[11px] text-ink-3">
                      {s.subjectCode}
                    </span>
                  ) : null}
                  {s.partial ? <Badge tone="neutral">partial</Badge> : null}
                </div>

                <p className="mt-1 text-[13px] text-ink-2">{s.reason}</p>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-mono text-[11px] text-ink-4">
                    {formatDuration(s.estimatedMinutes)}
                  </span>
                  <span
                    className={cn(
                      'font-mono text-[11px]',
                      s.dueDate && new Date(s.dueDate) < new Date()
                        ? 'text-live'
                        : 'text-ink-4',
                    )}
                  >
                    {formatDueDate(s.dueDate)}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
