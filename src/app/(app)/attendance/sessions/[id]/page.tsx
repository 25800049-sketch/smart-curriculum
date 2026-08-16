import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { requirePermissions } from '@/server/auth/current-user';
import { getRoster, getSessionForTeacher } from '@/server/attendance/service';
import { hasPermission } from '@/lib/permissions';
import { formatTime } from '@/config/periods';
import { Card } from '@/components/ui';
import { ThemeToggle } from '@/components/app-shell/theme-toggle';
import { RotatingQr } from '@/components/attendance/rotating-qr';
import { LiveRoster } from '@/components/attendance/live-roster';
import { CloseSessionButton } from './close-button';

export const metadata: Metadata = { title: 'Live session' };

/**
 * The teacher's live attendance screen — the one that gets projected.
 *
 * Composition is deliberate: the QR is the largest thing on the page because
 * it's what students in the back row must read, and the roster sits beside it
 * so the teacher can watch the count climb without switching views.
 */
export default async function LiveSessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requirePermissions(['attendance.session.read']);

  let session: Awaited<ReturnType<typeof getSessionForTeacher>>;
  try {
    session = await getSessionForTeacher(id, user.id);
  } catch {
    // Not found, or somebody else's session — both are "nothing to see here".
    notFound();
  }

  const roster = await getRoster(id);
  const canOverride = hasPermission(user.permissions, 'attendance.record.override');
  const canClose = hasPermission(user.permissions, 'attendance.session.close');
  const isOpen = session.status === 'open';

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-rule px-5 py-5 lg:px-8">
        <div className="min-w-0">
          <Link
            href="/attendance/sessions"
            className="eyebrow inline-flex items-center gap-1.5 hover:text-ink"
          >
            <ArrowLeft className="size-3" />
            All sessions
          </Link>

          <h1 className="mt-2 text-2xl font-extrabold tracking-[-0.02em] text-ink lg:text-[28px]">
            {session.subjectName}
          </h1>

          <p className="eyebrow mt-1.5">
            {session.subjectCode} · {session.className} · {session.periodLabel} ·{' '}
            {formatTime(session.start)}–{formatTime(session.end)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canClose && isOpen ? <CloseSessionButton sessionId={id} /> : null}
          <ThemeToggle />
        </div>
      </header>

      <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:p-8">
        <Card className="flex flex-col items-center justify-center px-6 py-8">
          {isOpen ? (
            <>
              <p className="eyebrow mb-1 flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-live live-dot" />
                Live · scan to mark attendance
              </p>
              <RotatingQr sessionId={id} className="mt-4" />
            </>
          ) : (
            <div className="py-16 text-center">
              <p className="eyebrow">Session closed</p>
              <p className="mt-2 max-w-xs text-sm text-ink-3">
                Attendance is final. Everyone who didn&apos;t scan was marked
                absent.
              </p>
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <LiveRoster
            sessionId={id}
            initialRoster={roster}
            canOverride={canOverride}
            sessionOpen={isOpen}
          />
        </Card>
      </div>
    </div>
  );
}
