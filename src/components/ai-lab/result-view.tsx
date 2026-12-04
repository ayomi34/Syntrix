"use client";

import { AlertTriangle, Sparkles, Table2 } from "lucide-react";
import { ChartView } from "./chart-view";
import type { AiChartSpec } from "@/lib/types";

export type ResultMetric = { label: string; value: string; hint: string | null };
export type ResultTable = { title: string; columns: string[]; rows: (string | number | null)[][] };

export type ComputedResult = {
  metrics: ResultMetric[];
  tables: ResultTable[];
  warnings: string[];
  chart: AiChartSpec | null;
  summary: string | null;
  facts?: string;
  interpretationError?: string | null;
  rowsAnalysed?: number;
  method?: string;
  model?: string | null;
};

export function ResultView({ result }: { result: ComputedResult }) {
  return (
    <div className="space-y-4">
      {result.metrics.length > 0 ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {result.metrics.map((metric) => (
            <div key={metric.label} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">{metric.label}</p>
              <p className="mt-0.5 break-words text-sm font-semibold text-slate-900">{metric.value}</p>
              {metric.hint ? <p className="text-[11px] text-slate-400">{metric.hint}</p> : null}
            </div>
          ))}
        </div>
      ) : null}

      {result.summary ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-800">
            <Sparkles className="h-3.5 w-3.5" /> AI interpretation of the computed results
          </p>
          <div className="prose prose-sm max-w-none whitespace-pre-wrap text-sm leading-6 text-slate-800">
            {result.summary}
          </div>
        </div>
      ) : result.interpretationError ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          The computation succeeded but the AI interpretation is unavailable: {result.interpretationError}
        </p>
      ) : null}

      {result.warnings.length > 0 ? (
        <div className="space-y-1">
          {result.warnings.map((warning, index) => (
            <p key={index} className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {warning}
            </p>
          ))}
        </div>
      ) : null}

      {result.chart ? <ChartView spec={result.chart} /> : null}

      {result.tables.map((table) => (
        <div key={table.title} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2">
            <Table2 className="h-3.5 w-3.5 text-slate-500" />
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">{table.title}</h4>
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-500">
                <tr>
                  {table.columns.map((column) => (
                    <th key={column} className="whitespace-nowrap px-3 py-2 font-medium">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {table.rows.slice(0, 200).map((row, rowIndex) => (
                  <tr key={rowIndex} className="hover:bg-slate-50/70">
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex} className="max-w-[280px] truncate px-3 py-1.5 text-slate-700" title={String(cell ?? "")}>
                        {cell === null || cell === undefined ? "None" : typeof cell === "number" ? Number(cell.toFixed(4)).toLocaleString("en-NG") : String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {table.rows.length > 200 ? (
            <p className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-500">Showing the first 200 of {table.rows.length} rows.</p>
          ) : null}
        </div>
      ))}

      <p className="text-[11px] text-slate-400">
        Computed from your dataset by the SYNTRIX engine{result.rowsAnalysed ? ` · ${result.rowsAnalysed.toLocaleString()} rows analysed` : ""}
        {result.model ? ` · interpretation by ${result.model}` : ""}.
      </p>
    </div>
  );
}
