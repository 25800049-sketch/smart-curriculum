import type { Metadata } from 'next';
import { requirePermissions } from '@/server/auth/current-user';
import { listClasses, listPeople, listSubjects } from '@/server/admin/service';
import { PageHeader } from '@/components/app-shell/page-header';
import { ClassesManager } from './classes-manager';

export const metadata: Metadata = { title: 'Classes & subjects' };

export default async function ClassesPage() {
  await requirePermissions(['class.manage', 'subject.manage'], 'any');

  const [classes, subjects, people] = await Promise.all([
    listClasses(),
    listSubjects(),
    listPeople({ roleCode: 'TEACHER' }),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow={`${classes.length} classes · ${subjects.length} subjects`}
        title="Classes & subjects"
      />

      <div className="p-5 lg:p-8">
        <ClassesManager
          initialClasses={classes}
          initialSubjects={subjects}
          teachers={people.map((t) => ({ id: t.id, name: t.name }))}
        />
      </div>
    </div>
  );
}
