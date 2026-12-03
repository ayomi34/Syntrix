"use client";

import Link from "next/link";
import { Database } from "lucide-react";
import type { LabDataset } from "./use-lab";

export function DatasetPicker({
  datasets,
  value,
  onChange,
  allowNone = false,
  label = "Dataset",
  disabled = false,
}: {
  datasets: LabDataset[];
  value: string | null;
  onChange: (value: string | null) => void;
  allowNone?: boolean;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <label className="block text-xs font-medium text-slate-600">
      {label}
      <select
        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value || null)}
        disabled={disabled}
      >
        {allowNone ? <option value="">No dataset</option> : <option value="">Select a dataset…</option>}
        {datasets.map((dataset) => (
          <option key={dataset.id} value={dataset.id}>
            {dataset.name} ({dataset.row_count.toLocaleString()} rows × {dataset.column_count} cols)
          </option>
        ))}
      </select>
      {datasets.length === 0 ? (
        <span className="mt-1 block text-xs font-normal text-slate-500">
          No datasets yet.{" "}
          <Link href="/ai-lab/datasets" className="font-medium text-emerald-700 hover:underline">
            Upload or import one
          </Link>
          .
        </span>
      ) : null}
    </label>
  );
}

export function DatasetSummary({ dataset }: { dataset: LabDataset | null }) {
  if (!dataset) return null;
  return (
    <div className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
      <Database className="mt-0.5 h-3.5 w-3.5" />
      <p>
        <span className="font-semibold">{dataset.name}</span> · {dataset.row_count.toLocaleString()} rows ×{" "}
        {dataset.column_count} columns · {dataset.source === "repository" ? "imported from the repository" : "uploaded"}
      </p>
    </div>
  );
}
