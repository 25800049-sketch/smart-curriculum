import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Shared primitives.
 *
 * Deliberately flat: modest radii, hairline rules, no shadows. Depth is carried
 * by the `rule` border colour rather than elevation, which keeps a dense
 * data screen calm — and keeps the indigo accent as the only colour that draws
 * the eye.
 */

/* ============================== Surface ============================== */

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-md border border-rule bg-chalk',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  eyebrow,
  action,
  className,
}: {
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-4 border-b border-rule px-5 py-4',
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow ? <div className="eyebrow mb-1">{eyebrow}</div> : null}
        <h2 className="truncate text-base font-semibold tracking-tight text-ink">
          {title}
        </h2>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/* =============================== Button =============================== */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-brand text-white hover:opacity-90 disabled:opacity-50 border border-transparent',
  secondary:
    'bg-chalk text-ink border border-rule hover:border-ink-3 hover:bg-paper',
  ghost: 'bg-transparent text-ink-2 hover:text-ink hover:bg-rule-soft border border-transparent',
  danger: 'bg-live text-white hover:opacity-90 border border-transparent',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px]',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-[15px]',
};

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-sm font-medium',
        'transition-colors duration-150',
        'disabled:cursor-not-allowed disabled:opacity-60',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}

function Spinner() {
  return (
    <span
      aria-hidden
      className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

/* =============================== Badge =============================== */

export type BadgeTone = 'neutral' | 'free' | 'live' | 'good' | 'warn';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-rule-soft text-ink-2',
  free: 'bg-brand-wash text-brand-deep',
  live: 'bg-live-wash text-live',
  good: 'bg-good-wash text-good',
  warn: 'bg-warn-wash text-warn',
};

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-xs px-2 py-0.5',
        'font-mono text-[11px] font-medium uppercase tracking-wider',
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ============================ Attendance bar ============================ */

/**
 * A percentage rendered as a filled rule rather than a ring or a donut.
 *
 * The 75% pass mark is drawn as a physical notch on the track, so a student
 * reads their standing against the threshold at a glance instead of doing
 * arithmetic against a number in a legend.
 */
export function AttendanceBar({
  percent,
  threshold = 75,
  className,
}: {
  percent: number;
  threshold?: number;
  className?: string;
}) {
  const safe = Math.max(0, Math.min(100, percent));
  const tone =
    safe >= threshold ? 'bg-good' : safe >= threshold - 10 ? 'bg-warn' : 'bg-live';

  return (
    <div className={cn('relative h-2 w-full rounded-xs bg-rule-soft', className)}>
      <div
        className={cn('h-full rounded-xs transition-[width] duration-500', tone)}
        style={{ width: `${safe}%` }}
      />
      <div
        aria-hidden
        title={`${threshold}% required`}
        className="absolute top-[-3px] h-[14px] w-px bg-ink-3"
        style={{ left: `${threshold}%` }}
      />
    </div>
  );
}

/* ============================== Stat ============================== */

export function Stat({
  label,
  value,
  sub,
  tone,
  className,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: 'good' | 'warn' | 'live';
  className?: string;
}) {
  const valueTone =
    tone === 'good'
      ? 'text-good'
      : tone === 'warn'
        ? 'text-warn'
        : tone === 'live'
          ? 'text-live'
          : 'text-ink';

  return (
    <div className={cn('px-5 py-4', className)}>
      <div className="eyebrow">{label}</div>
      <div
        className={cn(
          'mt-1.5 font-mono text-2xl font-medium tabular-nums tracking-tight',
          valueTone,
        )}
      >
        {value}
      </div>
      {sub ? <div className="mt-1 text-[13px] text-ink-3">{sub}</div> : null}
    </div>
  );
}

/**
 * Every list in the app renders through `@/components/ui/data-table` (shadcn's
 * `Table` primitive + TanStack Table) instead of a hand-rolled `<table>` — see
 * that file. There is deliberately no bare `Table`/`Th`/`Td` export here
 * anymore, so a new screen can't quietly reach for the old one-off markup
 * instead of the shared component.
 */

/* ============================== States ============================== */

/**
 * An empty screen is an invitation to act, so this always takes an action or an
 * explicit next step rather than just stating that there is nothing here.
 */
export function EmptyState({
  title,
  body,
  action,
  className,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('px-6 py-12 text-center', className)}>
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-3">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorNote({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      role="alert"
      className={cn(
        'rounded-sm border border-live/30 bg-live-wash px-3 py-2 text-[13px] text-live',
        className,
      )}
    >
      {children}
    </p>
  );
}

/* ============================== Form ============================== */

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('block', className)}>
      <span className="eyebrow block">{label}</span>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <span className="mt-1 block text-[13px] text-live">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[13px] text-ink-3">{hint}</span>
      ) : null}
    </label>
  );
}

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        'h-10 w-full rounded-sm border border-rule bg-chalk px-3 text-sm text-ink',
        'placeholder:text-ink-4',
        'focus:border-ink-3 focus:outline-none focus-visible:outline-2',
        'disabled:opacity-60',
        className,
      )}
      {...props}
    />
  );
});

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={cn(
        'h-10 w-full rounded-sm border border-rule bg-chalk px-3 text-sm text-ink',
        'focus:border-ink-3 focus:outline-none focus-visible:outline-2',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
});
