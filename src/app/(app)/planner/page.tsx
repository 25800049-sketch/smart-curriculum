import type { Metadata } from 'next';
import Link from 'next/link';
import { requirePermissions } from '@/server/auth/current-user';
import { buildDayPlan } from '@/server/planner/suggest';
import { getStudentBySubject } from '@/server/analytics/attendance';
import { listStudentTasks } from '@/server/planner/tasks';
import { Card, CardHeader, EmptyState } from '@/components/ui';
import { PageHeader } from '@/components/app-shell/page-header';
import { DayStrip } from '@/components/timetable/day-strip';
import { GapCard } from '@/components/planner/gap-card';
import { TaskList } from '@/components/planner/task-list';
import { DAY_NAMES } from '@/config/periods';
import { formatDate, formatDuration } from '@/lib/utils';

export const metadata: Metadata = { title: 'Planner' };

/**
 * The free-period planner.
 *
 * Reads top-down as the day itself does: the strip shows where you are, the
 * gaps show what's coming, and the task list sits underneath as the raw
 * material the suggestions are drawn from.
 */
export default async function PlannerPage() {
  const user = await requirePermissions(['planner.read']);

  const now = new Date();

  const [plan, tasks, bySubject] = await Promise.all([
    buildDayPlan(user.id, now),
    listStudentTasks(user.id),
    getStudentBySubject(user.id),
  ]);

  // When today has no classes the plan rolls forward to the next teaching day,
  // so the heading must name *that* day rather than today.
  const planDate = new Date(plan.date);
  const activeGap = plan.gaps.find((g) => g.active);

  return (
    <div>
      <PageHeader
        eyebrow={
          plan.isLookahead
            ? `Nothing on today · showing ${DAY_NAMES[plan.dayOfWeek]} ${formatDate(planDate)} · ${user.className ?? ''}`
            : `${DAY_NAMES[now.getDay()]} ${formatDate(now)} · ${user.className ?? ''}`
        }
        title={plan.isLookahead ? 'Your next teaching day' : 'Your day'}
        actions={
          <Link
            href="/timetable"
            className="hidden h-9 items-center rounded-sm border border-rule px-3 text-[13px] font-medium text-ink transition-colors hover:border-ink-3 sm:inline-flex"
          >
            Full week
          </Link>
        }
      />

      <div className="space-y-5 p-5 lg:p-8">
        {!plan.isTeachingDay ? (
          <Card>
            <EmptyState
              title="No classes today"
              body="Nothing is timetabled for today, so there are no free periods to plan around. Your week view shows what's coming up."
              action={
                <Link
                  href="/timetable"
                  className="inline-flex h-10 items-center rounded-sm border border-rule px-4 text-sm font-medium text-ink hover:border-ink-3"
                >
                  See the week
                </Link>
              }
            />
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader
                eyebrow={plan.isLookahead ? 'Coming up' : 'Today at a glance'}
                title={DAY_NAMES[plan.dayOfWeek]}
                action={
                  <span className="eyebrow">
                    {formatDuration(plan.totalFreeMinutes)} free
                  </span>
                }
              />
              <DayStrip cells={plan.schedule} now={plan.isLookahead ? planDate : now} />
            </Card>

            {activeGap ? (
              <div>
                <p className="eyebrow mb-2">You&apos;re free right now</p>
                <GapCard gap={activeGap} />
              </div>
            ) : null}

            <div>
              <p className="eyebrow mb-2">
                {plan.gaps.length === 0
                  ? 'Free periods'
                  : `${plan.gaps.length} free period${plan.gaps.length === 1 ? '' : 's'} on ${DAY_NAMES[plan.dayOfWeek]}`}
              </p>

              {plan.gaps.length === 0 ? (
                <Card>
                  <EmptyState
                    title="A full day"
                    body="Every period today is timetabled, so there's nothing to plan around. Your tasks are below for when a gap opens up."
                  />
                </Card>
              ) : (
                <div className="space-y-4">
                  {plan.gaps
                    .filter((g) => !g.active)
                    .map((gap) => (
                      <GapCard key={gap.startPeriod} gap={gap} />
                    ))}
                </div>
              )}
            </div>
          </>
        )}

        <TaskList
          initialTasks={tasks}
          subjects={bySubject.map((s) => ({
            subjectId: s.subjectId,
            subjectCode: s.subjectCode,
            subjectName: s.subjectName,
          }))}
        />
      </div>
    </div>
  );
}
