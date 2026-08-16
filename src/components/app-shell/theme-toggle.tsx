'use client';

import { Moon, Sun } from 'lucide-react';

/**
 * Light/dark toggle.
 *
 * Holds **no React state at all**. The theme already lives in exactly one place
 * — the `dark` class on `<html>`, applied before first paint by `ThemeScript` —
 * and mirroring it into state would mean:
 *
 *   - a `useEffect` that calls `setState` synchronously on mount (a cascading
 *     render), and
 *   - a `mounted` flag to dodge the hydration mismatch, since the server cannot
 *     know the stored preference.
 *
 * Swapping the icons with the `dark:` variant instead makes the DOM the single
 * source of truth. The correct icon is present in the very first server-rendered
 * HTML, so there is nothing to hydrate and nothing to flash.
 */
export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const next = !root.classList.contains('dark');
    root.classList.toggle('dark', next);
    try {
      localStorage.setItem('sca-theme', next ? 'dark' : 'light');
    } catch {
      // Storage blocked (private mode) — the theme still applies for this view.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      // Both labels ship; CSS reveals the right one. A screen reader announces
      // only the visible span, so the control is never mislabelled.
      className="grid size-9 place-items-center rounded-sm border border-rule text-ink-2 transition-colors hover:border-ink-3 hover:text-ink"
    >
      <span className="sr-only dark:hidden">Switch to dark theme</span>
      <span className="hidden dark:inline sr-only">Switch to light theme</span>

      <Moon className="size-4 dark:hidden" strokeWidth={1.75} aria-hidden />
      <Sun className="hidden size-4 dark:block" strokeWidth={1.75} aria-hidden />
    </button>
  );
}
