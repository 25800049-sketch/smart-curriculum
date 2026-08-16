import type { Metadata } from 'next';
import { requireUser } from '@/server/auth/current-user';
import { listActiveByUserId } from '@/server/auth/session';
import { Card, CardHeader } from '@/components/ui';
import { PageHeader } from '@/components/app-shell/page-header';
import { ChangePasswordForm } from './change-password-form';
import { formatDate, formatClock } from '@/lib/utils';

export const metadata: Metadata = { title: 'Account settings' };

export default async function SettingsPage() {
  const user = await requireUser();
  const sessions = await listActiveByUserId(user.id);

  return (
    <div>
      <PageHeader eyebrow={user.email} title="Account settings" />

      <div className="grid gap-5 p-5 lg:grid-cols-2 lg:p-8">
        <Card>
          <CardHeader eyebrow="Who you are" title="Profile" />
          <dl className="divide-y divide-rule-soft">
            <Row label="Name" value={user.displayName} />
            <Row label="Email" value={user.email} mono />
            <Row label="Role" value={user.roleName} />
            {user.rollNumber ? (
              <Row label="Roll number" value={user.rollNumber} mono />
            ) : null}
            {user.className ? <Row label="Class" value={user.className} mono /> : null}
            {user.department ? <Row label="Department" value={user.department} /> : null}
          </dl>

          <div className="border-t border-rule px-5 py-4">
            <p className="eyebrow mb-2">Your permissions</p>
            <div className="flex flex-wrap gap-1.5">
              {user.permissions.map((code) => (
                <span
                  key={code}
                  className="rounded-xs bg-rule-soft px-1.5 py-0.5 font-mono text-[10px] text-ink-2"
                >
                  {code}
                </span>
              ))}
            </div>
            <p className="mt-2.5 text-[13px] text-ink-3">
              These come from your role and decide both what the menu shows and
              what the API allows.
            </p>
          </div>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader eyebrow="Security" title="Change password" />
            <ChangePasswordForm />
          </Card>

          <Card>
            <CardHeader
              eyebrow="Where you're signed in"
              title={`${sessions.length} active session${sessions.length === 1 ? '' : 's'}`}
            />
            <ul className="divide-y divide-rule-soft">
              {sessions.map((s) => (
                <li key={s._id.toString()} className="px-5 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[13px] text-ink-2">
                      {describeAgent(s.userAgent)}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-ink-4">
                      {formatDate(s.createdAt)} {formatClock(s.createdAt)}
                    </span>
                  </div>
                  {s.ipAddress ? (
                    <span className="font-mono text-[11px] text-ink-4">
                      {s.ipAddress}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
            <p className="border-t border-rule px-5 py-3 text-[13px] text-ink-3">
              Sign out of all of them from the account menu at the bottom of the
              sidebar. Changing your password does the same automatically.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-5 py-3">
      <dt className="eyebrow">{label}</dt>
      <dd
        className={`text-right text-[13px] text-ink ${mono ? 'font-mono' : 'font-medium'}`}
      >
        {value}
      </dd>
    </div>
  );
}

/** A readable device name from the user-agent, rather than the raw string. */
function describeAgent(ua: string | null | undefined): string {
  if (!ua) return 'Unknown device';
  if (/iPhone|iPad/i.test(ua)) return 'iOS device';
  if (/Android/i.test(ua)) return 'Android device';
  if (/Edg\//i.test(ua)) return 'Edge on desktop';
  if (/Chrome\//i.test(ua)) return 'Chrome on desktop';
  if (/Safari\//i.test(ua)) return 'Safari on desktop';
  if (/Firefox\//i.test(ua)) return 'Firefox on desktop';
  if (/curl|Postman|node/i.test(ua)) return 'API client';
  return 'Unknown device';
}
