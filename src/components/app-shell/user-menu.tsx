'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, MonitorSmartphone } from 'lucide-react';
import { api } from '@/lib/api-client';
import type { CurrentUser } from '@/lib/types';

/**
 * Account menu.
 *
 * "Sign out everywhere" sits beside the ordinary sign-out because both are
 * genuinely useful and mean different things: one revokes this session, the
 * other revokes every session on every device — the recovery move after losing
 * a phone.
 */
export function UserMenu({
  user,
  children,
}: {
  user: CurrentUser;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function signOut(everywhere: boolean) {
    setBusy(true);
    try {
      await api.post(everywhere ? '/api/auth/logout-all' : '/api/auth/logout');
    } catch {
      // Even if the call fails the local cookies may already be gone; sending
      // the user to /login is the right outcome either way.
    }
    // Full reload rather than router.push: it clears every cached server
    // component payload, so no stale authenticated markup survives the logout.
    window.location.href = '/login';
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-sm px-1.5 py-1.5 text-left transition-colors hover:bg-rule-soft"
      >
        {children}
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute bottom-full left-0 z-30 mb-2 w-full min-w-52 overflow-hidden rounded-md border border-rule bg-chalk"
        >
          <div className="border-b border-rule px-3 py-2.5">
            <p className="truncate text-[13px] font-medium text-ink">
              {user.email}
            </p>
            <p className="eyebrow mt-0.5">{user.roleName}</p>
          </div>

          <button
            role="menuitem"
            type="button"
            disabled={busy}
            onClick={() => {
              setOpen(false);
              router.push('/settings');
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-ink-2 hover:bg-rule-soft hover:text-ink disabled:opacity-50"
          >
            <MonitorSmartphone className="size-3.5" strokeWidth={1.75} />
            Account settings
          </button>

          <button
            role="menuitem"
            type="button"
            disabled={busy}
            onClick={() => signOut(false)}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-ink-2 hover:bg-rule-soft hover:text-ink disabled:opacity-50"
          >
            <LogOut className="size-3.5" strokeWidth={1.75} />
            Sign out
          </button>

          <button
            role="menuitem"
            type="button"
            disabled={busy}
            onClick={() => signOut(true)}
            className="w-full border-t border-rule-soft px-3 py-2 text-left text-[13px] text-ink-3 hover:bg-rule-soft hover:text-live disabled:opacity-50"
          >
            Sign out everywhere
          </button>
        </div>
      ) : null}
    </div>
  );
}
