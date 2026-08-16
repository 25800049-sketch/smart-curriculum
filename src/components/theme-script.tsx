/**
 * Applies the saved theme before first paint.
 *
 * This has to be a blocking inline script in <head>. If we set the class in a
 * `useEffect` instead, the browser would paint the light palette first and then
 * repaint dark — the "theme flash" — because React only runs after hydration.
 *
 * Reading `localStorage` synchronously here is the standard trade: a few
 * microseconds of blocking work in exchange for never showing the wrong theme.
 */
const script = `
(function () {
  try {
    var stored = localStorage.getItem('sca-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (stored === 'dark' || (!stored && prefersDark)) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {
    // Private mode or blocked storage — fall back to the light default.
  }
})();
`;

export function ThemeScript() {
  // Safe: `script` is a module-level constant with no interpolation — no user
  // input or request data can reach it. This is the same approach next-themes
  // uses, and there is no non-blocking alternative that avoids the flash.
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
