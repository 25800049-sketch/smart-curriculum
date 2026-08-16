'use client';

import {
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ATTENDANCE_RISK_THRESHOLD } from '@/lib/constants';
import { AXIS_STYLE, ChartTooltip, GRID_PROPS, LegendKey } from './chart-parts';
import type { RechartsTooltipProps } from './chart-parts';

interface StudentLike {
  percent: number;
}

interface Band {
  label: string;
  min: number;
  max: number;
  count: number;
  belowThreshold: boolean;
}

/**
 * How the cohort is spread across attendance bands.
 *
 * A histogram, because the job is distribution — "how many students sit where",
 * which a table of 40 rows cannot answer at a glance and a single average
 * actively conceals. Two classes can share an 82% mean while one has nobody at
 * risk and the other has eight.
 *
 * Colour is **status, not identity**: bars below the 75% requirement are the
 * risk colour, the rest are the ordinary measure colour. That is legitimate
 * because the split is the chart's entire point, and identity is never
 * colour-alone — every band is labelled on the axis and the legend names both
 * states.
 */
export function DistributionChart({
  students,
  height = 220,
}: {
  students: StudentLike[];
  height?: number;
}) {
  const bands = buildBands(students);
  const total = students.length;

  if (total === 0) {
    return (
      <div
        style={{ height }}
        className="grid place-items-center px-5 text-center text-[13px] text-ink-3"
      >
        No attendance data to distribute yet.
      </div>
    );
  }

  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={bands} margin={{ top: 8, right: 12, bottom: 4, left: -16 }}>
          <CartesianGrid {...GRID_PROPS} />

          <XAxis
            dataKey="label"
            tick={AXIS_STYLE}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={AXIS_STYLE}
            tickLine={false}
            axisLine={false}
            width={40}
          />

          <Tooltip
            cursor={{ fill: 'var(--color-rule-soft)' }}
            content={<BandTooltip total={total} />}
          />

          {/* Rounded at the value end, square on the baseline — a bar is
              anchored to zero and rounding that end would float it. */}
          <Bar dataKey="count" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {bands.map((band) => (
              <Cell
                key={band.label}
                fill={
                  band.belowThreshold
                    ? 'var(--color-viz-risk)'
                    : 'var(--color-viz-measure)'
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      <LegendKey
        className="mt-3 px-5"
        items={[
          {
            label: `Below ${ATTENDANCE_RISK_THRESHOLD}% — at risk`,
            color: 'var(--color-viz-risk)',
          },
          { label: 'Meeting the requirement', color: 'var(--color-viz-measure)' },
        ]}
      />
    </div>
  );
}

/**
 * Bands are narrower around the threshold on purpose.
 *
 * A uniform 10-point bucketing would put 74% and 66% in different buckets but
 * 74% and 75% in the same one — hiding the only boundary anyone cares about.
 */
function buildBands(students: StudentLike[]): Band[] {
  const definitions: Omit<Band, 'count'>[] = [
    { label: '<50', min: 0, max: 50, belowThreshold: true },
    { label: '50–65', min: 50, max: 65, belowThreshold: true },
    { label: '65–75', min: 65, max: 75, belowThreshold: true },
    { label: '75–85', min: 75, max: 85, belowThreshold: false },
    { label: '85–95', min: 85, max: 95, belowThreshold: false },
    { label: '95+', min: 95, max: 100.01, belowThreshold: false },
  ];

  return definitions.map((band) => ({
    ...band,
    count: students.filter((s) => s.percent >= band.min && s.percent < band.max)
      .length,
  }));
}

function BandTooltip({
  active,
  payload,
  total,
}: RechartsTooltipProps & { total: number }) {
  if (!active || !payload?.length) return null;
  const band = payload[0].payload as Band;
  const share = total ? Math.round((band.count / total) * 100) : 0;

  return (
    <ChartTooltip
      label={`${band.label}% attendance`}
      rows={[
        {
          key: 'Students',
          value: `${band.count}`,
          swatch: band.belowThreshold
            ? 'var(--color-viz-risk)'
            : 'var(--color-viz-measure)',
        },
        { key: 'Share of cohort', value: `${share}%` },
      ]}
    />
  );
}
