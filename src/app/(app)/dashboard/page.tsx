import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ScanLine } from 'lucide-react';
import { requireUser } from '@/server/auth/current-user';
import { buildDayPlan } from '@/server/planner/suggest';
import {
  getInstitutionSummary,
  getClassSummaries,
  getStudentRows,
  getStudentSummary,
  getStudentBySubject,
  getStudentRecords,
  getDailyTrend,
} from '@/server/analytics/attendance';
import { getTeacherToday } from '@/server/attendance/service';
import { getTeacherClassIds } from '@/server/analytics/scope';
import { findCurrentPeriod } from '@/server/planner/free-periods';
import { hasPermission } from '@/lib/permissions';
import {
  AttendanceBar,
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Stat,
} from '@/components/ui';
import { PageHeader } from '@/components/app-shell/page-header';
import { DayStrip } from '@/components/timetable/day-strip';
import { GapCard } from '@/components/planner/gap-card';
import { ClassBars } from '@/components/analytics/class-bars';
import { TrendChart } from '@/components/analytics/trend-chart';
import { DistributionChart } from '@/components/analytics/distribution-chart';
import { ExportButtons } from '@/components/analytics/export-buttons';
import { StudentDataTable } from '@/components/analytics/student-data-table';
import { AttendanceRecordsTable } from '@/components/analytics/attendance-records-table';
import { DAY_NAMES, formatTime } from '@/config/periods';
import { ATTENDANCE_RISK_THRESHOLD } from '@/lib/constants';
import { formatDate, formatDuration, formatPercent } from '@/lib/utils';

export const metadata: Metadata = { title: 'Dashboard' };

/**
 * Everyone lands here — and everyone's whole picture lives here too.
 *
 * This used to be two routes: a "Dashboard" with today's schedule and a
 * separate "Analytics" with the trend charts and tables. Splitting them made
 * a teacher click away from their own class just to see the number the
 * dashboard was already summarizing. There's no information here that
 * shouldn't already show given the role's permissions, so the two are one
 * page now, sectioned by what each permission actually unlocks — the same
 * `analytics.self` / `analytics.class` / `analytics.institution` codes that
 * gated the old `/analytics` route still gate the sections below, just
 * inline instead of behind a second click.
 */
export default async function DashboardPage() {
  const user = await requireUser();

  if (user.roleCode === 'STUDENT') return <StudentDashboard user={user} />;
  if (user.roleCode === 'TEACHER') return <TeacherDashboard user={user} />;
  return <AdminDashboard user={user} />;
}

type User = Awaited<ReturnType<typeof requireUser>>;

function greeting(now: Date): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/* ============================= STUDENT ============================= */

async function StudentDashboard({ user }: { user: User }) {
  const now = new Date();
  const canSeeOwnAnalytics = hasPermission(user.permissions, 'analytics.self');

  const [plan, summary, bySubject, trend, records] = await Promise.all([
    buildDayPlan(user.id, now),
    getStudentSummary(user.id),
    getStudentBySubject(user.id),
    canSeeOwnAnalytics ? getDailyTrend({ studentId: user.id }, 30) : Promise.resolve([]),
    canSeeOwnAnalytics ? getStudentRecords(user.id, 40) : Promise.resolve([]),
  ]);

  const planDate = new Date(plan.date);
  // On a non-teaching day the plan is for a future date, so "right now" and the
  // active-gap highlight would both be meaningless against it.
  const current = plan.isLookahead ? null : findCurrentPeriod(plan.schedule, now);
  const activeGap = plan.gaps.find((g) => g.active);
  const nextGap = plan.gaps.find((g) => !g.active);

  return (
    <div>
      <PageHeader
        eyebrow={`${DAY_NAMES[now.getDay()]} ${formatDate(now)} · ${user.className ?? ''} · ${user.rollNumber ?? ''}`}
        title={`${greeting(now)}, ${user.firstName}`}
        actions={
          <Link
            href="/attendance/scan"
            className="inline-flex h-9 items-center gap-2 rounded-sm bg-brand px-3 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
          >
            <ScanLine className="size-3.5" strokeWidth={2} />
            Scan
          </Link>
        }
      />

      <div className="space-y-5 p-5 lg:p-8">
        {/* The hero: today as a strip, gaps swiped. The thesis of the app. */}
        <Card>
          <CardHeader
            eyebrow={
              current
                ? current.kind === 'free'
                  ? 'Right now — free period'
                  : `Right now — ${current.subjectCode} ${current.subjectName}`
                : plan.isLookahead
                  ? 'No classes today — your next teaching day'
                  : 'Today'
            }
            title={DAY_NAMES[plan.isLookahead ? plan.dayOfWeek : now.getDay()]}
            action={
              plan.isTeachingDay ? (
                <span className="eyebrow">
                  {formatDuration(plan.totalFreeMinutes)} free
                </span>
              ) : null
            }
          />
          {plan.isTeachingDay ? (
            <DayStrip cells={plan.schedule} now={plan.isLookahead ? planDate : now} />
          ) : (
            <EmptyState
              title="No classes today"
              body="Nothing is timetabled. Your week view shows what's next."
              action={
                <Link
                  href="/timetable"
                  className="inline-flex h-10 items-center rounded-sm border border-rule px-4 text-sm font-medium text-ink hover:border-ink-3"
                >
                  See the week
                </Link>
              }
            />
          )}
        </Card>

        {activeGap ? (
          <div>
            <p className="eyebrow mb-2">You&apos;re free right now</p>
            <GapCard gap={activeGap} />
          </div>
        ) : nextGap ? (
          <div>
            <p className="eyebrow mb-2">
              {plan.isLookahead
                ? `First free period on ${DAY_NAMES[plan.dayOfWeek]}`
                : 'Your next free period'}
            </p>
            <GapCard gap={nextGap} />
          </div>
        ) : null}

        {/* Everything below is what used to live on two separate pages —
            /analytics, then /attendance/me — both merged in here since there
            was never a reason a student's own numbers needed a second click. */}
        {canSeeOwnAnalytics ? (
          <>
            <Card>
              <div className="grid divide-y divide-rule sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <Stat
                  label="Overall"
                  value={formatPercent(summary.percent)}
                  tone={summary.atRisk ? 'live' : 'good'}
                  sub={`${summary.attended} of ${summary.total} periods`}
                />
                <Stat
                  label="Periods attended"
                  value={`${summary.attended}`}
                  sub={`of ${summary.total} recorded`}
                />
                <Stat label="Marked late" value={`${summary.late}`} sub="Still counts as attended" />
                <Stat
                  label="Missed"
                  value={`${summary.absent}`}
                  tone={summary.absent > 0 ? 'warn' : undefined}
                />
              </div>
              <div className="border-t border-rule px-5 py-4">
                <AttendanceBar percent={summary.percent} />
                <p className="mt-2 text-[13px] text-ink-3">
                  {summary.atRisk
                    ? `Below the ${ATTENDANCE_RISK_THRESHOLD}% requirement.`
                    : `Clear of the ${ATTENDANCE_RISK_THRESHOLD}% requirement.`}
                </p>
              </div>
            </Card>

            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardHeader eyebrow="Last 30 days" title="Attendance trend" />
                <div className="px-2 py-4">
                  <TrendChart data={trend} />
                </div>
              </Card>

              <Card>
                <CardHeader eyebrow="Weakest first" title="By subject" />
                {bySubject.length === 0 ? (
                  <EmptyState
                    title="Nothing recorded yet"
                    body="Your per-subject breakdown appears once you've attended a few periods."
                  />
                ) : (
                  <ul className="divide-y divide-rule-soft">
                    {bySubject.map((s) => (
                      <li key={s.subjectId} className="px-5 py-3.5">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-sm font-medium text-ink">
                            <span className="font-mono text-[11px] text-ink-3">
                              {s.subjectCode}
                            </span>{' '}
                            {s.subjectName}
                          </span>
                          <span
                            className={`font-mono text-sm tabular-nums ${s.atRisk ? 'text-live' : 'text-ink'}`}
                          >
                            {formatPercent(s.percent)}
                          </span>
                        </div>
                        <AttendanceBar percent={s.percent} className="mt-2" />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            <Card>
              <CardHeader eyebrow="The record" title="Recent periods" />
              {records.length === 0 ? (
                <EmptyState
                  title="No attendance recorded"
                  body="Scan the QR code your teacher projects to add your first record."
                />
              ) : (
                <AttendanceRecordsTable records={records} />
              )}
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}

/* ============================= TEACHER ============================= */

async function TeacherDashboard({ user }: { user: User }) {
  const now = new Date();
  const canSeeClassAnalytics = hasPermission(user.permissions, 'analytics.class');
  const classIds = await getTeacherClassIds(user.id);

  const [today, classes, students, trend] = await Promise.all([
    getTeacherToday(user.id),
    getClassSummaries(classIds),
    getStudentRows({ classIds }),
    canSeeClassAnalytics ? getDailyTrend({}, 30) : Promise.resolve([]),
  ]);

  const live = today.find((s) => s.sessionStatus === 'open');

  return (
    <div>
      <PageHeader
        eyebrow={`${DAY_NAMES[now.getDay()]} ${formatDate(now)} · ${user.department ?? 'Faculty'}`}
        title={`${greeting(now)}, ${user.firstName}`}
        actions={
          <Link
            href="/attendance/sessions"
            className="inline-flex h-9 items-center gap-2 rounded-sm bg-brand px-3 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
          >
            Take attendance
          </Link>
        }
      />

      <div className="space-y-5 p-5 lg:p-8">
        {live ? (
          <Card className="border-live">
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="eyebrow flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-live live-dot" />
                  Session live now
                </p>
                <p className="mt-1.5 text-base font-semibold text-ink">
                  {live.subjectName} · {live.className}
                </p>
                <p className="eyebrow mt-0.5">
                  {live.periodLabel} · {live.markedCount} of {live.expectedCount}{' '}
                  marked
                </p>
              </div>
              <Link
                href={`/attendance/sessions/${live.sessionId}`}
                className="inline-flex h-10 items-center gap-2 rounded-sm bg-brand px-4 text-sm font-medium text-white hover:opacity-90"
              >
                Open the screen
                <ArrowRight className="size-4" strokeWidth={1.75} />
              </Link>
            </div>
          </Card>
        ) : null}

        <Card>
          <CardHeader
            eyebrow="Your teaching load"
            title={`Today — ${today.length} period${today.length === 1 ? '' : 's'}`}
            action={
              <Link href="/attendance/sessions" className="eyebrow hover:text-ink">
                All sessions →
              </Link>
            }
          />
          {today.length === 0 ? (
            <EmptyState
              title="Nothing scheduled today"
              body="You have no timetabled periods. Your week view shows what's coming."
            />
          ) : (
            <ul className="divide-y divide-rule-soft">
              {today.map((slot) => (
                <li
                  key={`${slot.classId}-${slot.periodIndex}`}
                  className="flex flex-wrap items-center gap-4 px-5 py-3.5"
                >
                  <div className="w-16 shrink-0 font-mono text-[12px] tabular-nums text-ink-3">
                    {formatTime(slot.start).replace(/ (AM|PM)/, '')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {slot.subjectName}
                    </p>
                    <p className="eyebrow mt-0.5">
                      {slot.subjectCode} · {slot.className}
                    </p>
                  </div>
                  {slot.sessionStatus === 'open' ? (
                    <Badge tone="live">live</Badge>
                  ) : slot.sessionStatus === 'closed' ? (
                    <span className="font-mono text-[12px] tabular-nums text-ink-3">
                      {slot.markedCount}/{slot.expectedCount}
                    </span>
                  ) : (
                    <Badge tone="neutral">not started</Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Everything below is what used to live on a separate /analytics page. */}
        {canSeeClassAnalytics ? (
          <>
            <Card>
              <div className="grid divide-y divide-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <Stat
                  label="Your classes"
                  value={`${classes.length}`}
                  sub={`${students.length} students`}
                />
                <Stat
                  label="Average attendance"
                  value={
                    classes.length
                      ? formatPercent(
                          classes.reduce((sum, c) => sum + c.percent, 0) / classes.length,
                        )
                      : '—'
                  }
                />
                <Stat
                  label="Need attention"
                  value={`${students.filter((s) => s.atRisk).length}`}
                  tone={students.some((s) => s.atRisk) ? 'live' : 'good'}
                  sub={`Below ${ATTENDANCE_RISK_THRESHOLD}%`}
                />
              </div>
            </Card>

            {classes.length === 0 ? (
              <Card>
                <EmptyState
                  title="No classes assigned"
                  body="Analytics appear once you're teaching a subject with attendance recorded against it."
                />
              </Card>
            ) : (
              <>
                <div className="grid gap-5 lg:grid-cols-2">
                  <Card>
                    <CardHeader eyebrow="Last 30 days" title="Attendance trend" />
                    <div className="px-2 py-4">
                      <TrendChart data={trend} />
                    </div>
                  </Card>

                  <Card>
                    <CardHeader eyebrow="Where your students sit" title="Distribution" />
                    <div className="px-2 py-4">
                      <DistributionChart students={students} />
                    </div>
                  </Card>
                </div>

                <Card>
                  <CardHeader eyebrow="By class" title="Your classes" />
                  <div className="px-2 py-4">
                    <ClassBars classes={classes} />
                  </div>
                </Card>

                <Card>
                  <CardHeader
                    eyebrow="Lowest attendance first"
                    title="Your students"
                    action={<ExportButtons scope="class" />}
                  />
                  <StudentDataTable students={students} showClass={false} />
                </Card>
              </>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}

/* ============================== ADMIN ============================== */

async function AdminDashboard({ user }: { user: User }) {
  const now = new Date();
  const canSeeInstitutionAnalytics = hasPermission(
    user.permissions,
    'analytics.institution',
  );

  const [summary, classes, students, trend] = await Promise.all([
    getInstitutionSummary(),
    getClassSummaries(),
    getStudentRows(),
    canSeeInstitutionAnalytics ? getDailyTrend({}, 30) : Promise.resolve([]),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow={`${DAY_NAMES[now.getDay()]} ${formatDate(now)} · Administration`}
        title={`${greeting(now)}, ${user.firstName}`}
      />

      <div className="space-y-5 p-5 lg:p-8">
        <Card>
          <div className="grid divide-y divide-rule sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <Stat
              label="Average attendance"
              value={formatPercent(summary.overallPercent)}
              tone={summary.overallPercent < ATTENDANCE_RISK_THRESHOLD ? 'live' : 'good'}
              sub="Mean of every student's own rate"
            />
            <Stat
              label="Students"
              value={`${summary.studentCount}`}
              sub="With attendance on record"
            />
            <Stat
              label="At risk"
              value={`${summary.atRiskCount}`}
              tone={summary.atRiskCount > 0 ? 'live' : 'good'}
              sub={`Below ${ATTENDANCE_RISK_THRESHOLD}%`}
            />
            <Stat
              label="Sessions today"
              value={`${summary.sessionsToday}`}
              sub={`${summary.recordsToday} marks recorded`}
            />
          </div>
        </Card>

        {/* Everything below is what used to live on a separate /analytics page. */}
        {canSeeInstitutionAnalytics ? (
          <>
            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardHeader eyebrow="Last 30 days" title="Attendance trend" />
                <div className="px-2 py-4">
                  <TrendChart data={trend} />
                </div>
              </Card>

              <Card>
                <CardHeader
                  eyebrow="Where the cohort sits"
                  title="Distribution"
                  action={<span className="eyebrow">{students.length} students</span>}
                />
                <div className="px-2 py-4">
                  <DistributionChart students={students} />
                </div>
              </Card>
            </div>

            <Card>
              <CardHeader eyebrow="Across the institution" title="Attendance by class" />
              <div className="px-2 py-4">
                <ClassBars classes={classes} />
              </div>
            </Card>

            <Card>
              <CardHeader
                eyebrow="Lowest attendance first"
                title="Every student"
                action={<ExportButtons scope="institution" />}
              />
              <StudentDataTable students={students} showClass />
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
