import type { Metadata } from 'next';
import { requirePermissions } from '@/server/auth/current-user';
import { listClasses, listSubjects } from '@/server/admin/service';
import { Card, CardHeader, EmptyState } from '@/components/ui';
import { PageHeader } from '@/components/app-shell/page-header';
import { TimetableEditor } from './timetable-editor';

export const metadata: Metadata = { title: 'Master timetable' };

export default async function AdminTimetablePage() {
  await requirePermissions(['timetable.manage']);

  const [classes, subjects] = await Promise.all([listClasses(), listSubjects()]);

  return (
    <div>
      <PageHeader eyebrow="Administration" title="Master timetable" />

      <div className="p-5 lg:p-8">
        {classes.length === 0 ? (
          <Card>
            <EmptyState
              title="No classes to schedule"
              body="Create a class and at least one subject before building a timetable."
            />
          </Card>
        ) : (
          <Card>
            <CardHeader
              eyebrow="Click any cell to assign or clear it"
              title="Weekly grid"
            />
            <TimetableEditor
              classes={classes.map((c) => ({ id: c.id, code: c.code }))}
              subjects={subjects}
            />
          </Card>
        )}
      </div>
    </div>
  );
}
