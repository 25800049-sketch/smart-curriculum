import type { Metadata } from 'next';
import { getCurrentUser } from '@/server/auth/current-user';
import { AttendClient } from './attend-client';
import { SignInPrompt } from './sign-in-prompt';
import { Shell } from './shell';

export const metadata: Metadata = { title: 'Marking attendance' };

/**
 * Where a scanned QR code lands.
 *
 * This route lives **outside** the `(app)` group on purpose: it renders on a
 * phone, held at arm's length, in a room where the student has about ten seconds
 * before the code rotates. A sidebar and a page header would be pure obstruction.
 *
 * It is also excluded from `proxy.ts`'s protected prefixes, so a signed-out
 * student sees a real explanation of what they just scanned rather than a bare
 * login form with no context.
 */
export default async function AttendPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const user = await getCurrentUser();

  if (!user) {
    return <SignInPrompt token={token} />;
  }

  if (user.roleCode !== 'STUDENT') {
    return (
      <Shell>
        <p className="eyebrow">Not applicable</p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink">
          Attendance is marked by students
        </h1>
        <p className="mt-2 text-sm text-ink-3">
          You&apos;re signed in as {user.roleName.toLowerCase()}. Students scan
          this code on their own device to mark themselves present.
        </p>
      </Shell>
    );
  }

  return (
    <Shell>
      <AttendClient token={token} studentName={user.firstName} />
    </Shell>
  );
}
