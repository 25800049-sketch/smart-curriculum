import { redirect } from 'next/navigation';

/**
 * "My record" merged into `/dashboard` — a student's stats, trend, by-subject
 * breakdown, and full record table now live inline there, the same way
 * `/analytics` was folded in. This redirects rather than 404s for any old
 * link or bookmark.
 */
export default function MyAttendanceRedirect() {
  redirect('/dashboard');
}
