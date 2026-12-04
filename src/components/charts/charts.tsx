"use client";

import * as React from "react";

/**
 * SYNTRIX charts.
 *
 * Small, deterministic SVG renderers over real data. They are drawn here
 * rather than pulled in from a charting library so that the platform keeps
 * full control of the output and ships no extra client weight.
 */

export type Point = { x: number; y: number; label?: string };

const PALETTE = [
  "#059669",
  "#0f766e",
  "#0891b2",
  "#2563eb",
  "#7c3aed",
  "#c026d3",
  "#e11d48",
  "#ea580c",
  "#ca8a04",
  "#65a30d",
];

function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) return [min];
  const span = max - min;
  const step = Math.pow(10, Math.floor(Math.log10(span / count)));
  const error = (span / count) / step;
  const multiplier = error >= 7.5 ? 10 : error >= 3.5 ? 5 : error >= 1.5 ? 2 : 1;
  const interval = step * multiplier;
  const start = Math.floor(min / interval) * interval;
  const end = Math.ceil(max / interval) * interval;
  const ticks: number[] = [];
  for (let value = start; value <= end + interval / 2; value += interval) {
    ticks.push(Number(value.toFixed(10)));
  }
  return ticks;
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "None";
  const absolute = Math.abs(value);
  if (absolute >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (absolute >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  if (absolute >= 10) return value.toFixed(0);
  if (absolute >= 1) return value.toFixed(1);
  return value.toFixed(2);
}

function ChartFrame({
  title,
  subtitle,
  children,
  legend,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  legend?: { label: string; color: string }[];
}) {
  return (
    <figure className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
      <figcaption className="mb-3">
        <p className="text-sm font-semibold text-slate-900">{title}</p>
        {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
      </figcaption>
      {children}
      {legend && legend.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
          {legend.map((item) => (
            <span key={item.label} className="flex items-center gap-1.5 text-xs text-slate-600">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              {item.label}
            </span>
          ))}
        </div>
      ) : null}
    </figure>
  );
}

// ─── Bar chart ───────────────────────────────────────────────────────────

export function BarChart({
  title,
  subtitle,
  data,
  valueLabel = "Count",
}: {
  title: string;
  subtitle?: string;
  data: { label: string; value: number }[];
  valueLabel?: string;
}) {
  if (data.length === 0) return null;
  const width = 640;
  const height = 260;
  const padding = { top: 12, right: 16, bottom: 56, left: 56 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const max = Math.max(...data.map((item) => item.value), 1);
  const ticks = niceTicks(0, max, 4);
  const top = ticks[ticks.length - 1] || max;
  const barWidth = plotWidth / data.length;

  return (
    <ChartFrame title={title} subtitle={subtitle}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={`${title}: ${valueLabel} by category`}
      >
        {ticks.map((tick) => {
          const y = padding.top + plotHeight - (tick / top) * plotHeight;
          return (
            <g key={tick}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={y}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
              <text x={padding.left - 8} y={y + 4} textAnchor="end" fontSize={10} fill="#64748b">
                {formatNumber(tick)}
              </text>
            </g>
          );
        })}
        {data.map((item, index) => {
          const barHeight = (item.value / top) * plotHeight;
          const x = padding.left + index * barWidth + barWidth * 0.15;
          const widthOfBar = barWidth * 0.7;
          const y = padding.top + plotHeight - barHeight;
          return (
            <g key={`${item.label}-${index}`}>
              <rect
                x={x}
                y={y}
                width={widthOfBar}
                height={Math.max(0, barHeight)}
                rx={3}
                fill={PALETTE[index % PALETTE.length]}
              />
              <text
                x={x + widthOfBar / 2}
                y={padding.top + plotHeight + 14}
                textAnchor="end"
                fontSize={10}
                fill="#64748b"
                transform={`rotate(-35 ${x + widthOfBar / 2} ${padding.top + plotHeight + 14})`}
              >
                {item.label.length > 22 ? `${item.label.slice(0, 22)}…` : item.label}
              </text>
            </g>
          );
        })}
        <text
          x={padding.left - 40}
          y={padding.top + plotHeight / 2}
          fontSize={10}
          fill="#94a3b8"
          transform={`rotate(-90 ${padding.left - 40} ${padding.top + plotHeight / 2})`}
          textAnchor="middle"
        >
          {valueLabel}
        </text>
      </svg>
    </ChartFrame>
  );
}

// ─── Line chart ──────────────────────────────────────────────────────────

export function LineChart({
  title,
  subtitle,
  series,
  xLabel,
  yLabel,
}: {
  title: string;
  subtitle?: string;
  series: { name: string; points: Point[] }[];
  xLabel?: string;
  yLabel?: string;
}) {
  const allPoints = series.flatMap((item) => item.points);
  if (allPoints.length === 0) return null;

  const width = 640;
  const height = 280;
  const padding = { top: 14, right: 18, bottom: 46, left: 60 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const xs = allPoints.map((point) => point.x);
  const ys = allPoints.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const yTicks = niceTicks(minY, maxY === minY ? minY + 1 : maxY, 4);
  const yTop = yTicks[yTicks.length - 1] || maxY || 1;
  const yBottom = yTicks[0] ?? 0;
  const xSpan = maxX - minX || 1;
  const ySpan = yTop - yBottom || 1;

  const toX = (value: number) => padding.left + ((value - minX) / xSpan) * plotWidth;
  const toY = (value: number) =>
    padding.top + plotHeight - ((value - yBottom) / ySpan) * plotHeight;

  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      legend={series.map((item, index) => ({
        label: item.name,
        color: PALETTE[index % PALETTE.length],
      }))}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={title}
      >
        {yTicks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={y}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
              <text x={padding.left - 8} y={y + 4} textAnchor="end" fontSize={10} fill="#64748b">
                {formatNumber(tick)}
              </text>
            </g>
          );
        })}
        {series.map((item, index) => {
          const color = PALETTE[index % PALETTE.length];
          const path = item.points
            .map(
              (point, pointIndex) =>
                `${pointIndex === 0 ? "M" : "L"}${toX(point.x).toFixed(2)},${toY(point.y).toFixed(2)}`
            )
            .join(" ");
          return (
            <g key={item.name}>
              <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
              {item.points.length <= 40
                ? item.points.map((point, pointIndex) => (
                    <circle
                      key={pointIndex}
                      cx={toX(point.x)}
                      cy={toY(point.y)}
                      r={2.5}
                      fill={color}
                    >
                      <title>{`${item.name}: ${point.label ?? point.x} → ${formatNumber(point.y)}`}</title>
                    </circle>
                  ))
                : null}
            </g>
          );
        })}
        {xLabel ? (
          <text x={padding.left + plotWidth / 2} y={height - 10} textAnchor="middle" fontSize={10} fill="#94a3b8">
            {xLabel}
          </text>
        ) : null}
        {yLabel ? (
          <text
            x={padding.left - 44}
            y={padding.top + plotHeight / 2}
            fontSize={10}
            fill="#94a3b8"
            transform={`rotate(-90 ${padding.left - 44} ${padding.top + plotHeight / 2})`}
            textAnchor="middle"
          >
            {yLabel}
          </text>
        ) : null}
      </svg>
    </ChartFrame>
  );
}

// ─── Pie chart ───────────────────────────────────────────────────────────

export function PieChart({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle?: string;
  data: { label: string; value: number }[];
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0) return null;

  const size = 260;
  const radius = size / 2 - 12;
  const centre = size / 2;
  let angle = -Math.PI / 2;

  const slices = data.map((item, index) => {
    const slice = (item.value / total) * Math.PI * 2;
    const start = angle;
    const end = angle + slice;
    angle = end;
    const x1 = centre + radius * Math.cos(start);
    const y1 = centre + radius * Math.sin(start);
    const x2 = centre + radius * Math.cos(end);
    const y2 = centre + radius * Math.sin(end);
    const large = slice > Math.PI ? 1 : 0;
    return {
      ...item,
      color: PALETTE[index % PALETTE.length],
      path: `M${centre},${centre} L${x1},${y1} A${radius},${radius} 0 ${large} 1 ${x2},${y2} Z`,
      share: (item.value / total) * 100,
    };
  });

  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      legend={slices.map((slice) => ({ label: `${slice.label} (${slice.share.toFixed(1)}%)`, color: slice.color }))}
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="mx-auto h-auto w-full max-w-[320px]"
        role="img"
        aria-label={title}
      >
        {slices.map((slice) => (
          <path key={slice.label} d={slice.path} fill={slice.color} stroke="#ffffff" strokeWidth={1}>
            <title>{`${slice.label}: ${slice.value} (${slice.share.toFixed(1)}%)`}</title>
          </path>
        ))}
      </svg>
    </ChartFrame>
  );
}

// ─── Scatter chart ───────────────────────────────────────────────────────

export function ScatterChart({
  title,
  subtitle,
  points,
  xLabel,
  yLabel,
}: {
  title: string;
  subtitle?: string;
  points: Point[];
  xLabel?: string;
  yLabel?: string;
}) {
  if (points.length === 0) return null;
  const width = 640;
  const height = 300;
  const padding = { top: 14, right: 18, bottom: 46, left: 60 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const xSpan = maxX - minX || 1;
  const ySpan = maxY - minY || 1;
  const toX = (value: number) => padding.left + ((value - minX) / xSpan) * plotWidth;
  const toY = (value: number) =>
    padding.top + plotHeight - ((value - minY) / ySpan) * plotHeight;

  const yTicks = niceTicks(minY, maxY === minY ? minY + 1 : maxY, 4);

  return (
    <ChartFrame title={title} subtitle={subtitle}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={title}
      >
        {yTicks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="#e2e8f0" />
              <text x={padding.left - 8} y={y + 4} textAnchor="end" fontSize={10} fill="#64748b">
                {formatNumber(tick)}
              </text>
            </g>
          );
        })}
        <line
          x1={padding.left}
          x2={width - padding.right}
          y1={padding.top + plotHeight}
          y2={padding.top + plotHeight}
          stroke="#cbd5e1"
        />
        {points.map((point, index) => (
          <circle
            key={index}
            cx={toX(point.x)}
            cy={toY(point.y)}
            r={3.5}
            fill="#059669"
            fillOpacity={0.75}
          >
            <title>{`(${formatNumber(point.x)}, ${formatNumber(point.y)})`}</title>
          </circle>
        ))}
        {xLabel ? (
          <text x={padding.left + plotWidth / 2} y={height - 10} textAnchor="middle" fontSize={10} fill="#94a3b8">
            {xLabel}
          </text>
        ) : null}
        {yLabel ? (
          <text
            x={padding.left - 44}
            y={padding.top + plotHeight / 2}
            fontSize={10}
            fill="#94a3b8"
            transform={`rotate(-90 ${padding.left - 44} ${padding.top + plotHeight / 2})`}
            textAnchor="middle"
          >
            {yLabel}
          </text>
        ) : null}
      </svg>
    </ChartFrame>
  );
}

// ─── Histogram ───────────────────────────────────────────────────────────

export function HistogramChart({
  title,
  subtitle,
  bins,
  xLabel,
}: {
  title: string;
  subtitle?: string;
  bins: { binStart: number; binEnd: number; count: number }[];
  xLabel?: string;
}) {
  if (bins.length === 0) return null;
  const width = 640;
  const height = 260;
  const padding = { top: 14, right: 18, bottom: 48, left: 56 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const max = Math.max(...bins.map((bin) => bin.count), 1);
  const barWidth = plotWidth / bins.length;

  return (
    <ChartFrame title={title} subtitle={subtitle}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={title}
      >
        {bins.map((bin, index) => {
          const barHeight = (bin.count / max) * plotHeight;
          const x = padding.left + index * barWidth;
          return (
            <g key={index}>
              <rect
                x={x + 1}
                y={padding.top + plotHeight - barHeight}
                width={Math.max(1, barWidth - 2)}
                height={Math.max(0, barHeight)}
                fill="#0891b2"
                fillOpacity={0.85}
              >
                <title>{`${formatNumber(bin.binStart)} to ${formatNumber(bin.binEnd)}: ${bin.count}`}</title>
              </rect>
              {bins.length <= 20 ? (
                <text
                  x={x + barWidth / 2}
                  y={padding.top + plotHeight + 14}
                  textAnchor="middle"
                  fontSize={9}
                  fill="#64748b"
                >
                  {formatNumber(bin.binStart)}
                </text>
              ) : null}
            </g>
          );
        })}
        <line
          x1={padding.left}
          x2={width - padding.right}
          y1={padding.top + plotHeight}
          y2={padding.top + plotHeight}
          stroke="#cbd5e1"
        />
        <text
          x={padding.left - 40}
          y={padding.top + plotHeight / 2}
          fontSize={10}
          fill="#94a3b8"
          transform={`rotate(-90 ${padding.left - 40} ${padding.top + plotHeight / 2})`}
          textAnchor="middle"
        >
          Frequency
        </text>
        {xLabel ? (
          <text x={padding.left + plotWidth / 2} y={height - 8} textAnchor="middle" fontSize={10} fill="#94a3b8">
            {xLabel}
          </text>
        ) : null}
      </svg>
    </ChartFrame>
  );
}

// ─── Box plot ────────────────────────────────────────────────────────────

export function BoxPlotChart({
  title,
  subtitle,
  groups,
}: {
  title: string;
  subtitle?: string;
  groups: { label: string; min: number; q1: number; median: number; q3: number; max: number; outliers: number[] }[];
}) {
  if (groups.length === 0) return null;
  const width = 640;
  const height = 260;
  const padding = { top: 14, right: 18, bottom: 48, left: 60 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const allValues = groups.flatMap((group) => [
    group.min,
    group.max,
    ...group.outliers,
  ]);
  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  const span = max - min || 1;
  const toY = (value: number) => padding.top + plotHeight - ((value - min) / span) * plotHeight;
  const slot = plotWidth / groups.length;

  return (
    <ChartFrame title={title} subtitle={subtitle}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={title}
      >
        {groups.map((group, index) => {
          const centre = padding.left + slot * (index + 0.5);
          const boxWidth = Math.min(56, slot * 0.5);
          return (
            <g key={group.label}>
              <line
                x1={centre}
                x2={centre}
                y1={toY(group.min)}
                y2={toY(group.max)}
                stroke="#94a3b8"
                strokeWidth={1.5}
              />
              <line
                x1={centre - boxWidth / 4}
                x2={centre + boxWidth / 4}
                y1={toY(group.min)}
                y2={toY(group.min)}
                stroke="#94a3b8"
              />
              <line
                x1={centre - boxWidth / 4}
                x2={centre + boxWidth / 4}
                y1={toY(group.max)}
                y2={toY(group.max)}
                stroke="#94a3b8"
              />
              <rect
                x={centre - boxWidth / 2}
                y={toY(group.q3)}
                width={boxWidth}
                height={Math.max(1, toY(group.q1) - toY(group.q3))}
                fill="#059669"
                fillOpacity={0.18}
                stroke="#059669"
              />
              <line
                x1={centre - boxWidth / 2}
                x2={centre + boxWidth / 2}
                y1={toY(group.median)}
                y2={toY(group.median)}
                stroke="#065f46"
                strokeWidth={2.5}
              />
              {group.outliers.map((value, outlierIndex) => (
                <circle
                  key={outlierIndex}
                  cx={centre}
                  cy={toY(value)}
                  r={2.5}
                  fill="#e11d48"
                  fillOpacity={0.7}
                >
                  <title>{`outlier: ${formatNumber(value)}`}</title>
                </circle>
              ))}
              <text
                x={centre}
                y={padding.top + plotHeight + 16}
                textAnchor="middle"
                fontSize={10}
                fill="#64748b"
              >
                {group.label.length > 16 ? `${group.label.slice(0, 16)}…` : group.label}
              </text>
            </g>
          );
        })}
        <line
          x1={padding.left}
          x2={width - padding.right}
          y1={padding.top + plotHeight}
          y2={padding.top + plotHeight}
          stroke="#cbd5e1"
        />
      </svg>
    </ChartFrame>
  );
}

// ─── Correlation heatmap ─────────────────────────────────────────────────

export function HeatmapChart({
  title,
  subtitle,
  columns,
  matrix,
}: {
  title: string;
  subtitle?: string;
  columns: string[];
  matrix: (number | null)[][];
}) {
  if (columns.length === 0) return null;
  const cell = 46;
  const labelWidth = 110;
  const width = labelWidth + columns.length * cell;
  const height = 28 + columns.length * cell;

  const colorFor = (value: number | null): string => {
    if (value === null || !Number.isFinite(value)) return "#f1f5f9";
    if (value >= 0) {
      const intensity = Math.min(1, value);
      const green = Math.round(190 + 65 * (1 - intensity));
      return `rgb(209, ${green}, ${Math.round(250 - 80 * intensity)})`;
    }
    const intensity = Math.min(1, Math.abs(value));
    return `rgb(${Math.round(250 - 90 * intensity)}, ${Math.round(230 - 140 * intensity)}, ${Math.round(245 - 100 * intensity)})`;
  };

  return (
    <ChartFrame title={title} subtitle={subtitle}>
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ minWidth: `${width}px` }}
          className="h-auto w-full"
          role="img"
          aria-label={title}
        >
          {columns.map((column, rowIndex) => (
            <text
              key={`label-${column}`}
              x={labelWidth - 8}
              y={28 + rowIndex * cell + cell / 2 + 4}
              textAnchor="end"
              fontSize={10}
              fill="#475569"
            >
              {column.length > 18 ? `${column.slice(0, 18)}…` : column}
            </text>
          ))}
          {matrix.map((row, rowIndex) =>
            row.map((value, columnIndex) => (
              <g key={`${rowIndex}-${columnIndex}`}>
                <rect
                  x={labelWidth + columnIndex * cell}
                  y={28 + rowIndex * cell}
                  width={cell - 2}
                  height={cell - 2}
                  rx={3}
                  fill={colorFor(value)}
                  stroke="#ffffff"
                >
                  <title>
                    {`${columns[rowIndex]} × ${columns[columnIndex]}: ${
                      value === null ? "not computable" : value.toFixed(3)
                    }`}
                  </title>
                </rect>
                <text
                  x={labelWidth + columnIndex * cell + (cell - 2) / 2}
                  y={28 + rowIndex * cell + cell / 2 + 4}
                  textAnchor="middle"
                  fontSize={9}
                  fill="#0f172a"
                >
                  {value !== null && Number.isFinite(value) ? value.toFixed(2) : "None"}
                </text>
              </g>
            ))
          )}
        </svg>
      </div>
    </ChartFrame>
  );
}
