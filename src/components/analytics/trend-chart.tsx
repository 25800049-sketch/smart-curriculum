'use client';

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ATTENDANCE_RISK_THRESHOLD } from '@/lib/constants';
import { AXIS_STYLE, ChartTooltip, GRID_PROPS } from './chart-parts';
import type { RechartsTooltipProps } from './chart-parts';

export interface TrendPoint {
  date: string;
  percent: number;
  attended: number;
  total: number;
}

/**
 * Attendance over time.
 *
 * A line, because the job is change-over-time. **One series, so no legend box** —
 * the card title already names what is being plotted, and a legend for a single
 * line is furniture with no information in it.
 *
 * The 75% requirement is drawn as a labelled reference line rather than left to
 * the reader's arithmetic against the axis: the whole question a student asks of
 * this chart is "am I above the line", so the line should literally be there.
 *
 * Dots are hidden at rest and appear on hover. Marking every point would turn a
 * 30-day series into a wall of circles and hide the shape, which is the only
 * thing a trend chart is for.
 */
export function TrendChart({
  data,
  height = 220,
}: {
  data: TrendPoint[];
  height?: number;
}) {
  if (data.length === 0) {
    return (
      <div
        style={{ height }}
        className="grid place-items-center px-5 text-center text-[13px] text-ink-3"
      >
        No attendance recorded in this period yet.
      </div>
    );
  }

  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: -8 }}>
          <CartesianGrid {...GRID_PROPS} />

          <XAxis
            dataKey="date"
            tick={AXIS_STYLE}
            tickLine={false}
            axisLine={false}
            minTickGap={28}
            tickFormatter={(value: string) =>
              new Date(value).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
              })
            }
          />

          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tick={AXIS_STYLE}
            tickLine={false}
            axisLine={false}
            width={40}
            tickFormatter={(v: number) => `${v}%`}
          />

          <ReferenceLine
            y={ATTENDANCE_RISK_THRESHOLD}
            stroke="var(--color-ink-4)"
            strokeDasharray="3 3"
            label={{
              value: `${ATTENDANCE_RISK_THRESHOLD}% required`,
              position: 'insideTopRight',
              fill: 'var(--color-ink-3)',
              fontSize: 10,
              fontFamily: 'var(--font-mono)',
            }}
          />

          <Tooltip
            cursor={{ stroke: 'var(--color-ink-4)', strokeWidth: 1 }}
            content={<TrendTooltip />}
          />

          <Line
            type="monotone"
            dataKey="percent"
            stroke="var(--color-viz-measure)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--color-chalk)' }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function TrendTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as TrendPoint;

  return (
    <ChartTooltip
      label={new Date(point.date).toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      })}
      rows={[
        {
          key: 'Attendance',
          value: `${point.percent.toFixed(1)}%`,
          swatch: 'var(--color-viz-measure)',
        },
        { key: 'Periods', value: `${point.attended} of ${point.total}` },
      ]}
    />
  );
}
