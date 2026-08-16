import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requirePermissions } from '@/server/auth/current-user';
import { getStudentWeek, getTeacherWeek } from '@/server/planner/timetable';
import { Card, CardHeader } from '@/components/ui';
import { PageHeader } from '@/components/app-shell/page-header';
import { WeekGrid } from '@/components/timetable/week-grid';
import { DayStrip } from '@/components/timetable/day-strip';
import { detectGaps } from '@/server/planner/free-periods';
import { DAY_NAMES } from '@/config/periods';
import { formatDate } from '@/lib/utils';

export const metadata: Metadata = { title: 'Timetable' };

export default async function TimetablePage() {
  const user = await requirePermissions(['timetable.read']);

  // This shows a personal weekly schedule — a student's class grid or a
  // teacher's own load. An admin holds `timetable.read` via the `*` wildcard
  // but teaches no subject and belongs to no class, so `getTeacherWeek` would
  // return a page-shaped shell with nothing in it. Their equivalent is the
  // institution-wide editor at /admin/timetable.
  if (user.roleCode === 'ADMIN') redirect('/admin/timetable');

  const week =
    user.roleCode === 'STUDENT'
      ? await getStudentWeek(user.id)
      : await getTeacherWeek(user.id);

  const now = new Date();
  const today = week.days.find((d) => d.dayOfWeek === now.getDay());
  const todayGaps = today ? detectGaps(today.cells) : [];

  return (
    <div>
      <PageHeader
        eyebrow={`${week.contextLabel} · ${DAY_NAMES[now.getDay()]} ${formatDate(now)}`}
        title="Timetable"
      />

      <div className="space-y-5 p-5 lg:p-8">
        {today ? (
          <Card>
            <CardHeader
              eyebrow="Today"
              title={DAY_NAMES[now.getDay()]}
              action={
                <span className="eyebrow">
                  {todayGaps.length} free period
                  {todayGaps.length === 1 ? '' : 's'}
                </span>
              }
            />
            <DayStrip cells={today.cells} now={now} />
          </Card>
        ) : null}

        <Card>
          <CardHeader eyebrow="The full week" title="Monday to Sunday" />
          <WeekGrid week={week} highlightDay={now.getDay()} />
        </Card>
      </div>
    </div>
  );
}
