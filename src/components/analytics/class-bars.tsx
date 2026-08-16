'use client';

import {
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ATTENDANCE_RISK_THRESHOLD } from '@/lib/constants';
import { AXIS_STYLE, ChartTooltip, GRID_PROPS } from './chart-parts';
import type { RechartsTooltipProps } from './chart-parts';

export interface ClassBar {
  classId: string;
  classCode: string;
  percent: number;
  studentCount: number;
  atRiskCount: number;
}

/**
 * Attendance by class.
 *
 * **Horizontal** bars, because the labels are text: rotated or truncated class
 * codes on a vertical chart cost more legibility than the extra width does.
 *
 * A class is coloured by whether it clears the requirement, matching the
 * distribution chart, so the two read as one system rather than two unrelated
 * pictures. The threshold appears as a reference line for the same reason it
 * does there — it is the comparison being made.
 */
export function ClassBars({
  classes,
  height,
}: {
  classes: ClassBar[];
  height?: number;
}) {
  if (classes.length === 0) {
    return (
      <div className="grid h-40 place-items-center px-5 text-center text-[13px] text-ink-3">
        No class data yet.
      </div>
    );
  }

  // Height grows with the row count so bars keep a constant thickness rather
  // than stretching into slabs when there are only two classes.
  const computed = height ?? Math.max(140, classes.length * 46 + 40);

  return (
    <ResponsiveContainer width="100%" height={computed}>
      <BarChart
        data={classes}
        layout="vertical"
        margin={{ top: 8, right: 40, bottom: 4, left: 8 }}
        barCategoryGap={10} /* keeps a visible surface gap between bars */
      >
        <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />

        <XAxis
          type="number"
          domain={[0, 100]}
          ticks={[0, 25, 50, 75, 100]}
          tick={AXIS_STYLE}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v: number) => `${v}%`}
        />
        <YAxis
          type="category"
          dataKey="classCode"
          tick={AXIS_STYLE}
          tickLine={false}
          axisLine={false}
          width={64}
        />

        <ReferenceLine
          x={ATTENDANCE_RISK_THRESHOLD}
          stroke="var(--color-ink-4)"
          strokeDasharray="3 3"
        />

        <Tooltip
          cursor={{ fill: 'var(--color-rule-soft)' }}
          content={<ClassTooltip />}
        />

        <Bar dataKey="percent" radius={[0, 4, 4, 0]} isAnimationActive={false}>
          {classes.map((c) => (
            <Cell
              key={c.classId}
              fill={
                c.percent < ATTENDANCE_RISK_THRESHOLD
                  ? 'var(--color-viz-risk)'
                  : 'var(--color-viz-measure)'
              }
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function ClassTooltip({ active, payload }: RechartsTooltipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as ClassBar;

  return (
    <ChartTooltip
      label={row.classCode}
      rows={[
        {
          key: 'Average attendance',
          value: `${row.percent.toFixed(1)}%`,
          swatch:
            row.percent < ATTENDANCE_RISK_THRESHOLD
              ? 'var(--color-viz-risk)'
              : 'var(--color-viz-measure)',
        },
        { key: 'Students', value: `${row.studentCount}` },
        { key: 'At risk', value: `${row.atRiskCount}` },
      ]}
    />
  );
}
