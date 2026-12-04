"use client";

import * as React from "react";
import { AlertTriangle, Loader2, Table2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatNumber } from "@/lib/format";
import type { DatasetColumnStats } from "@/lib/types";

/**
 * Shows the real first rows of the dataset file with the column statistics
 * computed on the server from those rows.
 *
 * Nothing is simulated: the table is empty and says so when the file cannot
 * be read.
 */
export function DatasetPreviewTable({ datasetId }: { datasetId: string }) {
  const [state, setState] = React.useState<
    | { status: "idle" }
    | { status: "loading" }
    | { status: "error"; message: string }
    | {
        status: "ready";
        columns: DatasetColumnStats[];
        rows: (string | number | null)[][];
        totalRows: number | null;
        sampledRows: number;
        truncated: boolean;
      }
  >({ status: "idle" });

  React.useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });

    fetch(`/api/datasets/${datasetId}/preview`)
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(payload?.message ?? "The preview could not be loaded.");
        }
        if (cancelled) return;
        setState({
          status: "ready",
          columns: payload.columns ?? [],
          rows: payload.rows ?? [],
          totalRows: payload.totalRows ?? null,
          sampledRows: payload.sampledRows ?? 0,
          truncated: Boolean(payload.truncated),
        });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setState({
          status: "error",
          message:
            cause instanceof Error
              ? cause.message
              : "The preview could not be loaded.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [datasetId]);

  if (state.status === "idle" || state.status === "loading") {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Reading the file and computing column statistics…
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>{state.message}</p>
      </div>
    );
  }

  if (state.columns.length === 0) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
        <Table2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <p>This file has no readable rows, so there is nothing to preview.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <Badge variant="muted">{state.columns.length} columns</Badge>
        {state.totalRows !== null ? (
          <Badge variant="muted">{formatNumber(state.totalRows)} rows in file</Badge>
        ) : null}
        {state.truncated ? (
          <span className="text-amber-700">
            Large file, showing the first {formatNumber(state.sampledRows)} rows.
          </span>
        ) : null}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {state.columns.map((column) => (
                <th key={column.name} scope="col" className="px-3 py-2.5 font-medium">
                  <span className="block">{column.name}</span>
                  <span className="mt-0.5 block font-normal normal-case text-slate-400">
                    {column.type}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {state.rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="hover:bg-emerald-50/40">
                {row.map((cell, cellIndex) => (
                  <td
                    key={`${rowIndex}-${cellIndex}`}
                    className="max-w-[280px] truncate px-3 py-2 text-slate-700"
                    title={cell === null ? "missing" : String(cell)}
                  >
                    {cell === null ? (
                      <span className="text-xs uppercase text-slate-300">missing</span>
                    ) : (
                      String(cell)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[560px] text-left text-sm">
          <caption className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            Column statistics
          </caption>
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Column</th>
              <th scope="col" className="px-3 py-2 font-medium">Type</th>
              <th scope="col" className="px-3 py-2 font-medium">Missing</th>
              <th scope="col" className="px-3 py-2 font-medium">Distinct</th>
              <th scope="col" className="px-3 py-2 font-medium">Min</th>
              <th scope="col" className="px-3 py-2 font-medium">Max</th>
              <th scope="col" className="px-3 py-2 font-medium">Mean</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {state.columns.map((column) => (
              <tr key={column.name}>
                <td className="px-3 py-2 font-medium text-slate-800">{column.name}</td>
                <td className="px-3 py-2 text-slate-600">{column.type}</td>
                <td className="px-3 py-2 text-slate-600">{formatNumber(column.missing)}</td>
                <td className="px-3 py-2 text-slate-600">{formatNumber(column.distinct)}</td>
                <td className="px-3 py-2 text-slate-600">
                  {column.min === null ? "None" : formatNumber(column.min)}
                </td>
                <td className="px-3 py-2 text-slate-600">
                  {column.max === null ? "None" : formatNumber(column.max)}
                </td>
                <td className="px-3 py-2 text-slate-600">
                  {column.mean === null ? "None" : formatNumber(column.mean)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
