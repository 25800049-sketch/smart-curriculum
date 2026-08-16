import type { Metadata } from 'next';
import { requirePermissions } from '@/server/auth/current-user';
import { getAuditSummary, listAuditLog } from '@/server/audit/service';
import { Card, CardHeader, Stat } from '@/components/ui';
import { PageHeader } from '@/components/app-shell/page-header';
import { LogsManager } from './logs-manager';

export const metadata: Metadata = { title: 'Activity log' };

export default async function AdminLogsPage() {
  await requirePermissions(['audit.read']);

  const [logs, summary] = await Promise.all([
    listAuditLog({ limit: 150 }),
    getAuditSummary(),
  ]);

  return (
    <div>
      <PageHeader eyebrow={`${summary.eventsToday} events today`} title="Activity log" />

      <div className="space-y-5 p-5 lg:p-8">
        <Card>
          <div className="grid grid-cols-2 divide-y divide-rule sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <Stat label="Total events" value={`${summary.totalEvents}`} />
            <Stat label="Today" value={`${summary.eventsToday}`} />
            <Stat
              label="Failed sign-ins today"
              value={`${summary.failedLoginsToday}`}
              tone={summary.failedLoginsToday > 0 ? 'warn' : undefined}
            />
            <Stat label="Active people today" value={`${summary.activeActorsToday}`} />
          </div>
        </Card>

        <Card>
          <CardHeader eyebrow="Audit trail" title="Who did what" />
          <LogsManager initialLogs={logs} />
        </Card>
      </div>
    </div>
  );
}
