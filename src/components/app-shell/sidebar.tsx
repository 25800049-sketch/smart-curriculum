'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import {
  CalendarDays,
  ChartNoAxesColumn,
  ClipboardList,
  LayoutDashboard,
  Library,
  Menu,
  NotebookPen,
  Radio,
  ScanLine,
  ScrollText,
  Table2,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { NavIcon, NavSection } from '@/config/nav';
import type { CurrentUser } from '@/lib/types';
import { cn, initials } from '@/lib/utils';
import { UserMenu } from './user-menu';

const ICONS: Record<NavIcon, LucideIcon> = {
  'layout-dashboard': LayoutDashboard,
  'calendar-days': CalendarDays,
  'notebook-pen': NotebookPen,
  'scan-line': ScanLine,
  radio: Radio,
  'chart-no-axes-column': ChartNoAxesColumn,
  users: Users,
  library: Library,
  'table-2': Table2,
  'scroll-text': ScrollText,
  'clipboard-list': ClipboardList,
};

/**
 * The sidebar is a ruled column, not a stack of floating pills — closer to the
 * spine of a ledger than a typical app rail. Section titles use the same
 * uppercase mono treatment as a printed timetable header.
 *
 * `sections` arrives pre-filtered from the server layout, so this component
 * never sees a link the user cannot open.
 */
export function Sidebar({
  sections,
  user,
}: {
  sections: NavSection[];
  user: CurrentUser;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Mobile bar */}
      <div className="flex items-center justify-between border-b border-rule bg-chalk px-4 py-3 lg:hidden">
        <Wordmark />
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          className="grid size-9 place-items-center rounded-sm border border-rule text-ink-2"
        >
          {open ? <X className="size-4" /> : <Menu className="size-4" />}
        </button>
      </div>

      {/*
        `lg:h-dvh` makes the sidebar exactly viewport-tall, so the wordmark and
        the account menu stay pinned while its <nav> scrolls internally — an
        admin has ten items and needs that on a short screen.
      */}
      <aside
        className={cn(
          'flex-col border-r border-rule bg-chalk lg:flex lg:h-dvh lg:w-60 lg:shrink-0',
          open ? 'flex' : 'hidden',
        )}
      >
        <div className="hidden border-b border-rule px-5 py-4.5 lg:block">
          <Wordmark />
        </div>

        <nav className="flex-1 overflow-y-auto py-2">
          {sections.map((section) => (
            <div key={section.title} className="px-3 py-2">
              <div className="eyebrow px-2 pb-1.5">{section.title}</div>
              <ul>
                {section.items.map((item) => (
                  <li key={item.href}>
                    <NavLink
                      href={item.href}
                      icon={ICONS[item.icon]}
                      label={item.label}
                      onNavigate={() => setOpen(false)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-rule p-3">
          <UserMenu user={user}>
            <span className="grid size-8 shrink-0 place-items-center rounded-xs bg-ink font-mono text-[11px] font-semibold text-paper">
              {initials(user.firstName, user.lastName)}
            </span>
            <span className="min-w-0 text-left">
              <span className="block truncate text-[13px] font-medium text-ink">
                {user.displayName}
              </span>
              <span className="block truncate font-mono text-[11px] text-ink-3">
                {user.rollNumber ?? user.roleName}
              </span>
            </span>
          </UserMenu>
        </div>
      </aside>
    </>
  );
}

function NavLink({
  href,
  icon: Icon,
  label,
  onNavigate,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  // Prefix match so /attendance/sessions/123 keeps "Sessions" lit.
  const active = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex items-center gap-2.5 rounded-sm px-2 py-1.5 text-[13.5px] transition-colors',
        active
          ? 'font-medium text-ink'
          : 'text-ink-2 hover:bg-rule-soft hover:text-ink',
      )}
    >
      {/* The active marker is a rule in the margin, like a pen mark against a
          line in a printed list. */}
      {active ? (
        <span
          aria-hidden
          className="absolute -left-1 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-free"
        />
      ) : null}
      <Icon
        className={cn('size-4 shrink-0', active ? 'text-ink' : 'text-ink-3')}
        strokeWidth={1.75}
      />
      {label}
    </Link>
  );
}

function Wordmark() {
  return (
    <Link href="/dashboard" className="block leading-none">
      <span className="block text-[15px] font-extrabold tracking-tight text-ink">
        Smart Curriculum
      </span>
      <span className="eyebrow mt-1 block">Attendance &amp; Activity</span>
    </Link>
  );
}
