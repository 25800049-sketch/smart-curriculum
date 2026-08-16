import type { Metadata } from 'next';
import { requirePermissions } from '@/server/auth/current-user';
import { PageHeader } from '@/components/app-shell/page-header';
import { Card } from '@/components/ui';
import { ScannerClient } from './scanner-client';

export const metadata: Metadata = { title: 'Scan to mark attendance' };

/**
 * In-app scanner.
 *
 * The primary path is the phone's native camera app, which opens
 * `/attend/<token>` directly — fewer taps, no permission prompt. This page
 * exists for the cases where that doesn't apply: a laptop with a webcam, a
 * camera app that won't open unknown URLs, or a student who already has the app
 * open and would rather not leave it.
 */
export default async function ScanPage() {
  await requirePermissions(['attendance.mark']);

  return (
    <div>
      <PageHeader eyebrow="Attendance" title="Scan the code" />

      <div className="p-5 lg:p-8">
        <Card className="mx-auto max-w-lg px-5 py-6">
          <ScannerClient />
        </Card>
      </div>
    </div>
  );
}
