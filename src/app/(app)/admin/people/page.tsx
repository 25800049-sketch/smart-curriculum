import type { Metadata } from 'next';
import { requirePermissions } from '@/server/auth/current-user';
import { listClasses, listPeople } from '@/server/admin/service';
import { Card, CardHeader, Stat } from '@/components/ui';
import { PageHeader } from '@/components/app-shell/page-header';
import { PeopleManager } from './people-manager';

export const metadata: Metadata = { title: 'People' };

export default async function PeoplePage() {
  await requirePermissions(['user.create', 'user.update']);

  const [people, classes] = await Promise.all([listPeople(), listClasses()]);

  const counts = {
    students: people.filter((p) => p.roleCode === 'STUDENT').length,
    teachers: people.filter((p) => p.roleCode === 'TEACHER').length,
    inactive: people.filter((p) => p.roleCode !== 'ADMIN' && !p.isActive).length,
  };
  const visiblePeople = people.filter((p) => p.roleCode !== 'ADMIN');

  return (
    <div>
      <PageHeader
        eyebrow={`${counts.students} students · ${counts.teachers} teachers`}
        title="People"
      />

      <div className="space-y-5 p-5 lg:p-8">
        <Card>
          <div className="grid grid-cols-2 divide-y divide-rule sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <Stat label="Total accounts" value={`${visiblePeople.length}`} />
            <Stat label="Students" value={`${counts.students}`} />
            <Stat label="Teachers" value={`${counts.teachers}`} />
            <Stat
              label="Deactivated"
              value={`${counts.inactive}`}
              tone={counts.inactive > 0 ? 'warn' : undefined}
            />
          </div>
        </Card>

        <Card>
          <CardHeader eyebrow="Accounts" title="Everyone at the institution" />
          <PeopleManager
            initialPeople={visiblePeople}
            classes={classes.map((c) => ({ id: c.id, code: c.code }))}
          />
        </Card>
      </div>
    </div>
  );
}
