import Link from 'next/link';
import { Shell } from './shell';

/**
 * Shown when an unauthenticated phone scans the code.
 *
 * The `next` parameter carries the token through the login round trip, so the
 * student is returned here and marked without having to scan again — which
 * matters, because by the time they've typed a password the original code has
 * long since rotated.
 */
export function SignInPrompt({ token }: { token: string }) {
  const next = encodeURIComponent(`/attend/${token}`);

  return (
    <Shell>
      <p className="eyebrow">Attendance</p>
      <h1 className="mt-2 text-2xl font-extrabold tracking-[-0.02em] text-ink">
        Sign in to mark yourself present
      </h1>
      <p className="mt-2 text-sm text-ink-3">
        We&apos;ll bring you straight back here afterwards — no need to scan
        again, even if the code on screen has changed.
      </p>

      <Link
        href={`/login?next=${next}`}
        className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-sm bg-brand text-[15px] font-medium text-white transition-opacity hover:opacity-90"
      >
        Sign in
      </Link>
    </Shell>
  );
}
