'use client';

import type { TooltipContentProps } from 'recharts';

/**
 * Shared chart furniture.
 *
 * Two rules enforced here rather than repeated per chart:
 *  - Grid and axes are **recessive** — hairlines in the rule colour, no vertical
 *    grid, no axis lines. The data should be the only thing with weight.
 *  - Values and labels wear **text tokens, never the series colour**. A coloured
 *    swatch beside a label carries identity; colouring the text itself makes it
 *    harder to read for no extra information.
 */

export const AXIS_STYLE = {
  fontSize: 11,
  fontFamily: 'var(--font-mono)',
  fill: 'var(--color-ink-4)',
} as const;

export const GRID_PROPS = {
  stroke: 'var(--color-viz-grid)',
  strokeDasharray: '0',
  vertical: false,
} as const;

/**
 * Tooltip shell.
 *
 * Interactivity is the default for an SVG chart, not an extra: hovering is how a
 * reader gets the exact value without us labelling every point, which is what
 * keeps the plot area clean.
 */
export function ChartTooltip({
  label,
  rows,
}: {
  label: string;
  rows: { key: string; value: string; swatch?: string }[];
}) {
  return (
    <div className="rounded-sm border border-rule bg-chalk px-3 py-2 shadow-sm">
      <p className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
        {label}
      </p>
      {rows.map((row) => (
        <p
          key={row.key}
          className="mt-1 flex items-center gap-2 text-[13px] text-ink"
        >
          {row.swatch ? (
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-xs"
              style={{ background: row.swatch }}
            />
          ) : null}
          <span className="text-ink-2">{row.key}</span>
          <span className="ml-auto font-mono tabular-nums font-medium">
            {row.value}
          </span>
        </p>
      ))}
    </div>
  );
}

/**
 * `Partial<…>` is required: Recharts v3 types the `content` slot as receiving
 * the *full* props object, but it is rendered as `<MyTooltip />` with no props at
 * the call site — the library injects them at runtime. Without the Partial, TS
 * demands we pass `payload`, `coordinate`, and friends by hand.
 */
export type RechartsTooltipProps = Partial<TooltipContentProps<number, string>>;

/** Legend swatch + label, so identity is never carried by colour alone. */
export function LegendKey({
  items,
  className,
}: {
  items: { label: string; color: string }[];
  className?: string;
}) {
  return (
    <ul className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 ${className ?? ''}`}>
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="size-2 rounded-xs"
            style={{ background: item.color }}
          />
          <span className="font-mono text-[11px] text-ink-3">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
