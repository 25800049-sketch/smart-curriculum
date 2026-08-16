import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermissions } from '@/server/auth/current-user';
import {
  getTeacherSessions,
  getTeacherToday,
} from '@/server/attendance/service';
import { DAY_NAMES, formatTime } from '@/config/periods';
import { Badge, Card, CardHeader, EmptyState } from '@/components/ui';
import { PageHeader } from '@/components/app-shell/page-header';
import { formatDate } from '@/lib/utils';
import { OpenSessionButton } from './open-button';
import { AdHocSessionForm } from './adhoc-form';
import { SessionsHistoryTable } from './sessions-history-table';

export const metadata: Metadata = { title: 'Attendance sessions' };

/**
 * The teacher's home for attendance.
 *
 * Structured around *today* rather than a generic list, because that is the only
 * thing a teacher needs when they walk into a room. History sits underneath for
 * when they don't.
 */
export default async function SessionsPage() {
  const user = await requirePermissions(['attendance.session.read']);

  // Every query below is scoped to subjects `user.id` teaches. An admin holds
  // the permission via `*` but owns no subjects, so this would render as an
  // empty "nothing scheduled" shell with an ad-hoc form that immediately says
  // "you aren't assigned to any subjects" — not a page, a dead end.
  if (user.roleCode === 'ADMIN') redirect('/dashboard');

  const [today, recent] = await Promise.all([
    getTeacherToday(user.id),
    getTeacherSessions(user.id),
  ]);

  const now = new Date();
  const dayName = DAY_NAMES[now.getDay()];

  return (
    <div>
      <PageHeader
        eyebrow={`${dayName} ${formatDate(now)} · ${user.displayName}`}
        title="Attendance"
      />

      <div className="space-y-5 p-5 lg:p-8">
        <Card>
          <CardHeader
            eyebrow="Your teaching load"
            title={`Today — ${today.length} period${today.length === 1 ? '' : 's'}`}
          />

          {today.length === 0 ? (
            <div className="border-t border-rule-soft">
              <EmptyState
                title="Nothing on the timetable today"
                body="You have no scheduled periods. You can still open a session for any subject you teach — for a make-up class, an extra revision session, or a substitution."
              />
            </div>
          ) : (
            <ul className="divide-y divide-rule-soft">
              {today.map((slot) => (
                <li
                  key={`${slot.classId}-${slot.periodIndex}`}
                  className="flex flex-wrap items-center gap-4 px-5 py-4"
                >
                  <div className="w-20 shrink-0">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-ink-3">
                      P{slot.periodIndex + 1}
                    </div>
                    <div className="font-mono text-[12px] text-ink-2 tabular-nums">
                      {formatTime(slot.start)}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {slot.subjectName}
                    </p>
                    <p className="eyebrow mt-0.5">
                      {slot.subjectCode} · {slot.className}
                      {slot.room ? ` · ${slot.room}` : ''}
                    </p>
                  </div>

                  {slot.sessionId ? (
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[12px] tabular-nums text-ink-2">
                        {slot.markedCount}/{slot.expectedCount}
                      </span>
                      {slot.sessionStatus === 'open' ? (
                        <Badge tone="live">
                          <span className="size-1.5 rounded-full bg-live live-dot" />
                          Live
                        </Badge>
                      ) : (
                        <Badge tone="neutral">Closed</Badge>
                      )}
                      <Link
                        href={`/attendance/sessions/${slot.sessionId}`}
                        className="rounded-sm border border-rule px-3 py-1.5 text-[13px] font-medium text-ink transition-colors hover:border-ink-3"
                      >
                        {slot.sessionStatus === 'open' ? 'Open screen' : 'Review'}
                      </Link>
                    </div>
                  ) : (
                    <OpenSessionButton
                      classId={slot.classId}
                      subjectId={slot.subjectId}
                      periodIndex={slot.periodIndex}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            eyebrow="Off the timetable"
            title="Start a session manually"
          />
          <AdHocSessionForm compact />
        </Card>

        <Card>
          <CardHeader eyebrow="History" title="Recent sessions" />

          {recent.length === 0 ? (
            <EmptyState
              title="No sessions yet"
              body="Once you take attendance for a period, it'll show up here with its final numbers."
            />
          ) : (
            <SessionsHistoryTable sessions={recent} />
          )}
        </Card>
      </div>
    </div>
  );
}
