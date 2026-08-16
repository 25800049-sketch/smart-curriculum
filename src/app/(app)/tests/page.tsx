import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requirePermissions } from '@/server/auth/current-user';
import {
  listTeacherSubjects,
  listTestsForClass,
  listTestsForTeacher,
} from '@/server/tests/service';
import { Card, CardHeader } from '@/components/ui';
import { PageHeader } from '@/components/app-shell/page-header';
import { TestsManager } from './tests-manager';

export const metadata: Metadata = { title: 'Tests' };

/**
 * One page, two roles.
 *
 * A teacher gets the announce form plus a list of tests they've called; a
 * student gets a read-only list of what's coming up for their class. Admin is
 * redirected away for the same reason it's redirected off `/attendance/
 * sessions` — it holds both permissions via `*` but owns no subjects and has
 * no class, so there's nothing here for it to do.
 */
export default async function TestsPage() {
  const user = await requirePermissions(['test.manage', 'test.read'], 'any');

  if (user.roleCode === 'ADMIN') redirect('/dashboard');

  const isTeacher = user.roleCode === 'TEACHER';

  const [tests, subjects] = await Promise.all([
    isTeacher
      ? listTestsForTeacher(user.id)
      : user.classId
        ? listTestsForClass(user.classId)
        : Promise.resolve([]),
    isTeacher ? listTeacherSubjects(user.id) : Promise.resolve([]),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow={
          isTeacher
            ? 'Announce a test — every student in the class gets an email'
            : 'Upcoming tests for your class'
        }
        title="Tests"
      />

      <div className="p-5 lg:p-8">
        <Card>
          <CardHeader
            eyebrow={isTeacher ? 'Your subjects' : 'Schedule'}
            title={isTeacher ? 'Announce a test' : 'Tests for your class'}
          />
          <TestsManager initialTests={tests} subjects={subjects} isTeacher={isTeacher} />
        </Card>
      </div>
    </div>
  );
}
