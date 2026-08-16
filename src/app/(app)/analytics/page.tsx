import { redirect } from 'next/navigation';

/**
 * Analytics merged into `/dashboard` — a teacher clicking away from their own
 * class just to see the number the dashboard was already summarizing was the
 * whole problem with having two routes. This one redirects rather than 404s,
 * for anything that still links here (a bookmark, browser history).
 */
export default function AnalyticsRedirect() {
  redirect('/dashboard');
}
