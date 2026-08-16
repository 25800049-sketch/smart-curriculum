import { ThemeToggle } from './theme-toggle';

/**
 * Page header.
 *
 * **Sticky, not scrolling.** `<main>` is the scroll container (see the app
 * layout), so without `sticky top-0` this header would slide away the moment a
 * long table scrolled — leaving the page with no title and no actions. It sits
 * above the content with an opaque background so rows pass cleanly underneath.
 *
 * Kept deliberately compact: it is chrome on every screen, so every pixel it
 * takes is a row of data the reader does not see.
 *
 * The eyebrow carries the context a printed timetable puts in its header —
 * date, class, period — in the mono/tracked treatment used throughout, so
 * "where am I" is answered before the title is read.
 */
export function PageHeader({
  eyebrow,
  title,
  actions,
}: {
  eyebrow?: React.ReactNode;
  title: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-rule bg-paper px-5 py-3 lg:px-8">
      <div className="min-w-0">
        {eyebrow ? <div className="eyebrow leading-tight">{eyebrow}</div> : null}
        <h1 className="truncate text-lg font-extrabold leading-tight tracking-[-0.02em] text-ink lg:text-xl">
          {title}
        </h1>
      </div>
      <div className="flex items-center gap-2">
        {actions}
        <ThemeToggle />
      </div>
    </header>
  );
}
