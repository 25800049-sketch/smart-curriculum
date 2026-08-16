'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { ErrorNote } from '@/components/ui';
import { SelectField } from '@/components/ui/select-field';
import { DAY_SHORT, formatTime } from '@/config/periods';
import { cn } from '@/lib/utils';
import { formatDuration } from '@/lib/utils';

interface SubjectRow {
  id: string;
  code: string;
  name: string;
  classId: string;
  teacherName: string;
}

interface Cell {
  kind: 'class' | 'free';
  periodIndex: number;
  start: string;
  end: string;
  subjectId?: string;
  subjectCode?: string;
  teacherName?: string;
}

interface Week {
  days: { dayOfWeek: number; cells: Cell[]; freeMinutes: number }[];
  periods: { index: number; label: string; start: string; end: string }[];
  totalClasses: number;
  totalFreeMinutes: number;
}

/**
 * Direct-manipulation timetable editor.
 *
 * Editing happens in the grid itself rather than through a separate form,
 * because the grid *is* the mental model — an admin thinks "Tuesday period 3",
 * not "create a slot record". Selecting the blank option clears the cell, which
 * is literally how a free period gets created: by the absence of a row.
 *
 * Each save writes one cell and the server rejects teacher clashes across
 * classes, so a conflict is caught at the moment it's made rather than
 * discovered later by a teacher standing in the wrong room.
 */
export function TimetableEditor({
  classes,
  subjects,
}: {
  classes: { id: string; code: string }[];
  subjects: SubjectRow[];
}) {
  const [classId, setClassId] = useState(classes[0]?.id ?? '');
  const [week, setWeek] = useState<Week | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const classSubjects = subjects.filter((s) => s.classId === classId);

  const load = useCallback(async (id: string) => {
    if (!id) return;
    setWeek(null);
    try {
      setWeek(
        await api.get<Week>(`/api/admin/timetable?classId=${encodeURIComponent(id)}`),
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not load');
    }
  }, []);

  useEffect(() => {
    // Refetch when the selected class changes. `load` sets state only after an
    // await, so this is a subscription to an external system (the API), not a
    // synchronous render cascade.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(classId);
  }, [classId, load]);

  async function setCell(dayOfWeek: number, periodIndex: number, subjectId: string) {
    const key = `${dayOfWeek}-${periodIndex}`;
    setSaving(key);
    setError(null);
    try {
      await api.put('/api/admin/timetable', {
        classId,
        dayOfWeek,
        periodIndex,
        subjectId: subjectId || null,
      });
      await load(classId);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not save');
    } finally {
      setSaving(null);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 border-b border-rule px-5 py-3">
        <SelectField
          className="w-44"
          aria-label="Class"
          value={classId}
          onValueChange={setClassId}
          options={classes.map((c) => ({ value: c.id, label: c.code }))}
        />

        {week ? (
          <span className="eyebrow">
            {week.totalClasses} periods scheduled ·{' '}
            {formatDuration(week.totalFreeMinutes)} free
          </span>
        ) : null}
      </div>

      {error ? (
        <div className="px-5 py-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      ) : null}

      {classSubjects.length === 0 ? (
        <p className="px-5 py-6 text-sm text-ink-3">
          This class has no subjects yet. Add one under Classes &amp; subjects
          before scheduling.
        </p>
      ) : !week ? (
        <div className="space-y-2 p-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-xs bg-rule-soft" />
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[900px] p-5">
            <div
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `3.25rem repeat(${week.periods.length}, minmax(0, 1fr))`,
              }}
            >
              <div />
              {week.periods.map((p) => (
                <div key={p.index} className="pb-1 text-center">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                    P{p.index + 1}
                  </div>
                  <div className="font-mono text-[9px] tabular-nums text-ink-4">
                    {formatTime(p.start).replace(/ (AM|PM)/, '')}
                  </div>
                </div>
              ))}

              {week.days.map((day) => (
                <DayRow
                  key={day.dayOfWeek}
                  day={day}
                  subjects={classSubjects}
                  saving={saving}
                  onChange={setCell}
                />
              ))}
            </div>

            <p className="mt-4 border-t border-rule-soft pt-3 text-[13px] text-ink-3">
              Leaving a cell blank makes it a{' '}
              <span className="swipe rounded-xs px-1.5 font-mono text-[11px] text-brand-deep">
                free period
              </span>{' '}
              — that&apos;s what the student planner fills.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function DayRow({
  day,
  subjects,
  saving,
  onChange,
}: {
  day: Week['days'][number];
  subjects: SubjectRow[];
  saving: string | null;
  onChange: (dayOfWeek: number, periodIndex: number, subjectId: string) => void;
}) {
  return (
    <>
      <div className="flex items-center font-mono text-[10px] font-medium uppercase tracking-wider text-ink-3">
        {DAY_SHORT[day.dayOfWeek]}
      </div>

      {day.cells.map((cell) => {
        const key = `${day.dayOfWeek}-${cell.periodIndex}`;
        const isFree = cell.kind === 'free';

        return (
          <div
            key={cell.periodIndex}
            className={cn(
              'relative rounded-xs',
              isFree ? 'swipe' : 'border border-rule-soft bg-paper',
              saving === key && 'opacity-50',
            )}
          >
            <select
              aria-label={`${DAY_SHORT[day.dayOfWeek]} period ${cell.periodIndex + 1}`}
              value={cell.subjectId ?? ''}
              disabled={saving === key}
              onChange={(e) =>
                onChange(day.dayOfWeek, cell.periodIndex, e.target.value)
              }
              className={cn(
                'h-12 w-full cursor-pointer appearance-none bg-transparent px-1.5 text-center',
                'font-mono text-[11px] font-semibold',
                'focus:outline-none focus-visible:outline-2',
              )}
            >
              <option value="">— free —</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code}
                </option>
              ))}
            </select>
          </div>
        );
      })}
    </>
  );
}
