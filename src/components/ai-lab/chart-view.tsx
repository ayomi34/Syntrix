"use client";

import * as React from "react";
import { Download, ImageDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AiChartSpec } from "@/lib/types";

const PALETTE = ["#059669", "#0ea5e9", "#f59e0b", "#8b5cf6", "#ef4444", "#14b8a6", "#6366f1", "#ec4899"];

const WIDTH = 760;
const HEIGHT = 400;
const MARGIN = { top: 46, right: 24, bottom: 78, left: 64 };
const PLOT_W = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_H = HEIGHT - MARGIN.top - MARGIN.bottom;

function niceMax(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const magnitude = 10 ** exponent;
  const normalised = value / magnitude;
  const step = normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 5 ? 5 : 10;
  return step * magnitude;
}

function fmt(value: number): string {
  if (!Number.isFinite(value)) return "None";
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  if (Number.isInteger(value)) return String(value);
  if (Math.abs(value) < 0.01) return value.toExponential(1);
  return value.toFixed(2).replace(/\.0+$/, "");
}

function truncate(label: string, max = 16): string {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "chart";
}

export function ChartView({ spec, compact = false }: { spec: AiChartSpec; compact?: boolean }) {
  const svgRef = React.useRef<SVGSVGElement>(null);

  async function exportSvg() {
    const svg = svgRef.current;
    if (!svg) return;
    const source = new XMLSerializer().serializeToString(svg);
    download(new Blob([source], { type: "image/svg+xml" }), `${slug(spec.title)}.svg`);
  }

  async function exportPng() {
    const svg = svgRef.current;
    if (!svg) return;
    const source = new XMLSerializer().serializeToString(svg);
    const image = new Image();
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = WIDTH * 2;
      canvas.height = HEIGHT * 2;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((png) => {
        if (png) download(png, `${slug(spec.title)}.png`);
      }, "image/png");
      URL.revokeObjectURL(url);
    };
    image.src = url;
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
      <div className="flex items-start justify-between gap-3 px-1 pb-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{spec.title}</h3>
          {spec.subtitle ? <p className="text-xs text-slate-500">{spec.subtitle}</p> : null}
        </div>
        <div className="flex shrink-0 gap-1">
          <Button variant="ghost" size="sm" onClick={exportPng} title="Download PNG">
            <ImageDown className="h-4 w-4" />
            <span className="sr-only">PNG</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={exportSvg} title="Download SVG">
            <Download className="h-4 w-4" />
            <span className="sr-only">SVG</span>
          </Button>
        </div>
      </div>
      <div className={compact ? "overflow-hidden" : "overflow-x-auto"}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`${spec.title}. ${spec.chartType} chart.`}
          className="h-auto w-full sm:min-w-[420px]"
          style={{ fontFamily: "Inter, system-ui, sans-serif" }}
        >
          <rect width={WIDTH} height={HEIGHT} fill="#ffffff" />
          <Body spec={spec} />
        </svg>
      </div>
    </div>
  );
}

function Body({ spec }: { spec: AiChartSpec }) {
  if (spec.chartType === "pie") return <PieBody spec={spec} />;
  if (spec.chartType === "heatmap") return <HeatmapBody spec={spec} />;
  if (spec.chartType === "box") return <BoxBody spec={spec} />;
  if (spec.chartType === "scatter") return <ScatterBody spec={spec} />;
  if (spec.chartType === "line" || spec.chartType === "area") return <LineBody spec={spec} />;
  return <BarBody spec={spec} />;
}

function Axes({
  xTicks,
  yTicks,
  xLabel,
  yLabel,
}: {
  xTicks: { position: number; label: string }[];
  yTicks: { position: number; label: string }[];
  xLabel: string | null;
  yLabel: string | null;
}) {
  return (
    <g>
      {yTicks.map((tick) => (
        <g key={`y-${tick.position}-${tick.label}`}>
          <line
            x1={MARGIN.left}
            x2={MARGIN.left + PLOT_W}
            y1={MARGIN.top + PLOT_H - tick.position}
            y2={MARGIN.top + PLOT_H - tick.position}
            stroke="#e2e8f0"
            strokeWidth={1}
          />
          <text
            x={MARGIN.left - 8}
            y={MARGIN.top + PLOT_H - tick.position + 4}
            textAnchor="end"
            fontSize={11}
            fill="#64748b"
          >
            {tick.label}
          </text>
        </g>
      ))}
      {xTicks.map((tick) => (
        <text
          key={`x-${tick.position}-${tick.label}`}
          x={MARGIN.left + tick.position}
          y={MARGIN.top + PLOT_H + 18}
          textAnchor={tick.label.length > 10 ? "end" : "middle"}
          fontSize={11}
          fill="#475569"
          transform={tick.label.length > 10 ? `rotate(-25 ${MARGIN.left + tick.position} ${MARGIN.top + PLOT_H + 18})` : undefined}
        >
          {tick.label}
        </text>
      ))}
      <line
        x1={MARGIN.left}
        x2={MARGIN.left}
        y1={MARGIN.top}
        y2={MARGIN.top + PLOT_H}
        stroke="#cbd5e1"
      />
      <line
        x1={MARGIN.left}
        x2={MARGIN.left + PLOT_W}
        y1={MARGIN.top + PLOT_H}
        y2={MARGIN.top + PLOT_H}
        stroke="#cbd5e1"
      />
      {xLabel ? (
        <text x={MARGIN.left + PLOT_W / 2} y={HEIGHT - 12} textAnchor="middle" fontSize={11} fill="#334155">
          {xLabel}
        </text>
      ) : null}
      {yLabel ? (
        <text
          x={16}
          y={MARGIN.top + PLOT_H / 2}
          textAnchor="middle"
          fontSize={11}
          fill="#334155"
          transform={`rotate(-90 16 ${MARGIN.top + PLOT_H / 2})`}
        >
          {yLabel}
        </text>
      ) : null}
    </g>
  );
}

function Legend({ series }: { series: AiChartSpec["series"] }) {
  if (series.length < 2) return null;
  return (
    <g>
      {series.slice(0, 8).map((entry, index) => (
        <g key={`${entry.name}-${index}`} transform={`translate(${MARGIN.left + index * 130}, 22)`}>
          <rect width={10} height={10} y={-8} fill={PALETTE[index % PALETTE.length]} rx={2} />
          <text x={15} y={1} fontSize={10} fill="#475569">
            {truncate(entry.name, 16)}
          </text>
        </g>
      ))}
    </g>
  );
}

function BarBody({ spec }: { spec: AiChartSpec }) {
  const labels = spec.series[0]?.points.map((point) => point.label) ?? [];
  const max = niceMax(Math.max(0, ...spec.series.flatMap((series) => series.points.map((point) => point.y))));
  const groupWidth = labels.length > 0 ? PLOT_W / labels.length : PLOT_W;
  const barWidth = Math.max(4, (groupWidth * 0.7) / Math.max(1, spec.series.length));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({
    position: fraction * PLOT_H,
    label: fmt(max * fraction),
  }));
  const xTicks = labels.map((label, index) => ({ position: groupWidth * index + groupWidth / 2, label: truncate(label, 14) }));

  return (
    <g>
      <Legend series={spec.series} />
      <Axes xTicks={xTicks} yTicks={yTicks} xLabel={spec.xLabel} yLabel={spec.yLabel} />
      {spec.series.map((series, seriesIndex) =>
        series.points.map((point, index) => {
          const height = max === 0 ? 0 : (Math.max(0, point.y) / max) * PLOT_H;
          return (
            <rect
              key={`${series.name}-${index}`}
              x={MARGIN.left + groupWidth * index + groupWidth * 0.15 + seriesIndex * barWidth}
              y={MARGIN.top + PLOT_H - height}
              width={barWidth - 1}
              height={height}
              fill={PALETTE[seriesIndex % PALETTE.length]}
              rx={2}
            >
              <title>{`${point.label}: ${fmt(point.y)}`}</title>
            </rect>
          );
        })
      )}
    </g>
  );
}

function LineBody({ spec }: { spec: AiChartSpec }) {
  const points = spec.series[0]?.points ?? [];
  const all = spec.series.flatMap((series) => series.points);
  const max = niceMax(Math.max(0, ...all.map((point) => point.y)));
  const min = Math.min(0, ...all.map((point) => point.y));
  const span = max - min || 1;
  const step = points.length > 1 ? PLOT_W / (points.length - 1) : PLOT_W;
  const xOf = (index: number) => MARGIN.left + (points.length > 1 ? step * index : PLOT_W / 2);
  const yOf = (value: number) => MARGIN.top + PLOT_H - ((value - min) / span) * PLOT_H;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({
    position: fraction * PLOT_H,
    label: fmt(min + span * fraction),
  }));
  const every = Math.max(1, Math.ceil(points.length / 8));
  const xTicks = points
    .filter((_, index) => index % every === 0)
    .map((point, index) => ({ position: index * every * step, label: truncate(point.label, 12) }));

  return (
    <g>
      <Legend series={spec.series} />
      <Axes xTicks={xTicks} yTicks={yTicks} xLabel={spec.xLabel} yLabel={spec.yLabel} />
      {spec.chartType === "area" && spec.series[0] ? (
        <path
          d={`M ${xOf(0)} ${MARGIN.top + PLOT_H} ${spec.series[0].points.map((point, index) => `L ${xOf(index)} ${yOf(point.y)}`).join(" ")} L ${xOf(spec.series[0].points.length - 1)} ${MARGIN.top + PLOT_H} Z`}
          fill={PALETTE[0]}
          opacity={0.15}
        />
      ) : null}
      {spec.series.map((series, seriesIndex) => (
        <g key={series.name}>
          <polyline
            points={series.points.map((point, index) => `${xOf(index)},${yOf(point.y)}`).join(" ")}
            fill="none"
            stroke={PALETTE[seriesIndex % PALETTE.length]}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {series.points.map((point, index) => (
            <circle
              key={index}
              cx={xOf(index)}
              cy={yOf(point.y)}
              r={2.5}
              fill={PALETTE[seriesIndex % PALETTE.length]}
            >
              <title>{`${point.label}: ${fmt(point.y)}`}</title>
            </circle>
          ))}
        </g>
      ))}
    </g>
  );
}

function ScatterBody({ spec }: { spec: AiChartSpec }) {
  const points = spec.series[0]?.points ?? [];
  const xs = points.map((point) => point.x ?? 0);
  const ys = points.map((point) => point.y);
  const line = spec.series[1]?.points ?? [];
  const allX = [...xs, ...line.map((point) => point.x ?? 0)];
  const allY = [...ys, ...line.map((point) => point.y)];
  const xMin = Math.min(...allX);
  const xMax = Math.max(...allX);
  const yMin = Math.min(...allY);
  const yMax = Math.max(...allY);
  const xSpan = xMax - xMin || 1;
  const ySpan = yMax - yMin || 1;
  const xOf = (value: number) => MARGIN.left + ((value - xMin) / xSpan) * PLOT_W;
  const yOf = (value: number) => MARGIN.top + PLOT_H - ((value - yMin) / ySpan) * PLOT_H;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({ position: fraction * PLOT_H, label: fmt(yMin + ySpan * fraction) }));
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({ position: fraction * PLOT_W, label: fmt(xMin + xSpan * fraction) }));

  return (
    <g>
      <Axes xTicks={xTicks} yTicks={yTicks} xLabel={spec.xLabel} yLabel={spec.yLabel} />
      {points.map((point, index) => (
        <circle key={index} cx={xOf(point.x ?? 0)} cy={yOf(point.y)} r={3} fill={PALETTE[0]} opacity={0.65}>
          <title>{`(${fmt(point.x ?? 0)}, ${fmt(point.y)})`}</title>
        </circle>
      ))}
      {line.length === 2 ? (
        <line
          x1={xOf(line[0].x ?? 0)}
          y1={yOf(line[0].y)}
          x2={xOf(line[1].x ?? 0)}
          y2={yOf(line[1].y)}
          stroke="#0f172a"
          strokeWidth={2}
          strokeDasharray="6 4"
        />
      ) : null}
    </g>
  );
}

function PieBody({ spec }: { spec: AiChartSpec }) {
  const points = spec.series[0]?.points ?? [];
  const total = points.reduce((sum, point) => sum + Math.max(0, point.y), 0) || 1;
  const cx = MARGIN.left + PLOT_W / 2 - 70;
  const cy = MARGIN.top + PLOT_H / 2;
  const radius = Math.min(PLOT_W, PLOT_H) / 2 - 12;
  let angle = -Math.PI / 2;

  return (
    <g>
      {points.map((point, index) => {
        const slice = (Math.max(0, point.y) / total) * Math.PI * 2;
        const start = angle;
        const end = angle + slice;
        angle = end;
        const large = slice > Math.PI ? 1 : 0;
        const x1 = cx + radius * Math.cos(start);
        const y1 = cy + radius * Math.sin(start);
        const x2 = cx + radius * Math.cos(end);
        const y2 = cy + radius * Math.sin(end);
        if (slice <= 0) return null;
        return (
          <path
            key={index}
            d={`M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`}
            fill={PALETTE[index % PALETTE.length]}
            stroke="#ffffff"
            strokeWidth={1}
          >
            <title>{`${point.label}: ${fmt(point.y)} (${((point.y / total) * 100).toFixed(1)}%)`}</title>
          </path>
        );
      })}
      {points.slice(0, 8).map((point, index) => (
        <g key={`legend-${index}`} transform={`translate(${WIDTH - 230}, ${MARGIN.top + 14 + index * 20})`}>
          <rect width={10} height={10} fill={PALETTE[index % PALETTE.length]} rx={2} />
          <text x={15} y={9} fontSize={11} fill="#334155">
            {truncate(`${point.label} (${((point.y / total) * 100).toFixed(1)}%)`, 26)}
          </text>
        </g>
      ))}
    </g>
  );
}

function HeatmapBody({ spec }: { spec: AiChartSpec }) {
  const rows = (spec.meta?.rows as string[] | undefined) ?? spec.series.map((series) => series.name);
  const columns = (spec.meta?.columns as string[] | undefined) ?? spec.series[0]?.points.map((point) => point.label) ?? [];
  const cellW = PLOT_W / Math.max(1, columns.length);
  const cellH = PLOT_H / Math.max(1, rows.length);
  const colorFor = (value: number) => {
    const clamped = Math.max(-1, Math.min(1, value));
    if (clamped >= 0) {
      const alpha = 0.08 + clamped * 0.85;
      return `rgba(5, 150, 105, ${alpha.toFixed(3)})`;
    }
    const alpha = 0.08 + Math.abs(clamped) * 0.85;
    return `rgba(220, 38, 38, ${alpha.toFixed(3)})`;
  };

  return (
    <g>
      {spec.series.map((row, rowIndex) =>
        row.points.map((point, columnIndex) => (
          <g key={`${rowIndex}-${columnIndex}`}>
            <rect
              x={MARGIN.left + columnIndex * cellW}
              y={MARGIN.top + rowIndex * cellH}
              width={cellW - 1.5}
              height={cellH - 1.5}
              fill={colorFor(point.y)}
              rx={2}
            >
              <title>{`${rows[rowIndex]} × ${columns[columnIndex]}: ${point.y.toFixed(3)}`}</title>
            </rect>
            <text
              x={MARGIN.left + columnIndex * cellW + cellW / 2}
              y={MARGIN.top + rowIndex * cellH + cellH / 2 + 4}
              textAnchor="middle"
              fontSize={9}
              fill={Math.abs(point.y) > 0.5 ? "#ffffff" : "#0f172a"}
            >
              {point.y.toFixed(2)}
            </text>
          </g>
        ))
      )}
      {columns.map((column, index) => (
        <text
          key={`col-${index}`}
          x={MARGIN.left + index * cellW + cellW / 2}
          y={MARGIN.top - 8}
          textAnchor="start"
          fontSize={10}
          fill="#475569"
          transform={`rotate(-35 ${MARGIN.left + index * cellW + cellW / 2} ${MARGIN.top - 8})`}
        >
          {truncate(column, 14)}
        </text>
      ))}
      {rows.map((row, index) => (
        <text
          key={`row-${index}`}
          x={MARGIN.left - 8}
          y={MARGIN.top + index * cellH + cellH / 2 + 3}
          textAnchor="end"
          fontSize={10}
          fill="#475569"
        >
          {truncate(row, 14)}
        </text>
      ))}
    </g>
  );
}

function BoxBody({ spec }: { spec: AiChartSpec }) {
  const groups = (spec.meta?.groups as
    | { name: string; min: number; q1: number; median: number; q3: number; max: number; n: number }[]
    | undefined) ?? [];
  if (groups.length === 0) {
    return <text x={WIDTH / 2} y={HEIGHT / 2} textAnchor="middle" fontSize={12} fill="#64748b">No box data</text>;
  }
  const values = groups.flatMap((group) => [group.min, group.max]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const yOf = (value: number) => MARGIN.top + PLOT_H - ((value - min) / span) * PLOT_H;
  const groupWidth = PLOT_W / groups.length;
  const boxWidth = Math.min(70, groupWidth * 0.5);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({ position: fraction * PLOT_H, label: fmt(min + span * fraction) }));
  const xTicks = groups.map((group, index) => ({ position: groupWidth * index + groupWidth / 2, label: truncate(group.name, 14) }));

  return (
    <g>
      <Axes xTicks={xTicks} yTicks={yTicks} xLabel={spec.xLabel} yLabel={spec.yLabel} />
      {groups.map((group, index) => {
        const center = MARGIN.left + groupWidth * index + groupWidth / 2;
        return (
          <g key={group.name}>
            <line x1={center} x2={center} y1={yOf(group.max)} y2={yOf(group.min)} stroke="#334155" strokeWidth={1.5} />
            <line x1={center - boxWidth / 3} x2={center + boxWidth / 3} y1={yOf(group.max)} y2={yOf(group.max)} stroke="#334155" strokeWidth={1.5} />
            <line x1={center - boxWidth / 3} x2={center + boxWidth / 3} y1={yOf(group.min)} y2={yOf(group.min)} stroke="#334155" strokeWidth={1.5} />
            <rect
              x={center - boxWidth / 2}
              y={yOf(group.q3)}
              width={boxWidth}
              height={Math.max(1, yOf(group.q1) - yOf(group.q3))}
              fill="#d1fae5"
              stroke="#059669"
              strokeWidth={1.5}
              rx={2}
            >
              <title>{`${group.name}: median ${fmt(group.median)}, IQR ${fmt(group.q1)} to ${fmt(group.q3)}, n=${group.n}`}</title>
            </rect>
            <line x1={center - boxWidth / 2} x2={center + boxWidth / 2} y1={yOf(group.median)} y2={yOf(group.median)} stroke="#065f46" strokeWidth={2.5} />
          </g>
        );
      })}
    </g>
  );
}
