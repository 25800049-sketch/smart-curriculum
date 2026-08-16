/**
 * Bare centred shell for the scan flow.
 *
 * In its own module so `page.tsx` and `sign-in-prompt.tsx` can both use it
 * without importing each other — a cycle that would otherwise be created by
 * exporting it from the page.
 */
export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
