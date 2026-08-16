import { requireUser } from '@/server/auth/current-user';
import { filterNav } from '@/config/nav';
import { Sidebar } from '@/components/app-shell/sidebar';

/**
 * The authenticated shell.
 *
 * Two things happen here that make the whole authorization story hold together:
 *
 *  1. `requireUser()` validates the session **against the database** — this is
 *     the real gate. `proxy.ts` only checked a marker cookie, so a forged cookie
 *     gets exactly this far and no further.
 *
 *  2. The nav is filtered on the **server**, before any HTML is sent. A client
 *     filter would ship every link to the browser and hide some with CSS, which
 *     leaks the app's shape; and it would flash the full menu on first paint.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const sections = filterNav(user.permissions, {
    hasClass: Boolean(user.classId),
    roleCode: user.roleCode,
  });

  return (
    /*
      Scroll ownership, and why it differs by breakpoint:

      On desktop the shell is pinned to the viewport (`lg:h-dvh` +
      `lg:overflow-hidden`) and `<main>` becomes the scroll container. Without
      this the *document* scrolls, and the sidebar — being just a tall flex
      child — slides away with the content.

      On mobile the sidebar is a collapsible panel that sits *above* the page,
      so it must stay in normal document flow. Pinning it there would trap the
      content in a short scroll area under the menu.
    */
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:flex-row lg:overflow-hidden">
      <Sidebar sections={sections} user={user} />
      <main className="min-w-0 flex-1 lg:overflow-y-auto">{children}</main>
    </div>
  );
}
