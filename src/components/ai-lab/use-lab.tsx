"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";
import type { AiDatasetColumn } from "@/lib/types";

export type LabDataset = {
  id: string;
  name: string;
  description: string | null;
  source: "upload" | "repository";
  file_name: string | null;
  file_size: number | null;
  row_count: number;
  column_count: number;
  columns: AiDatasetColumn[];
  created_at: string;
  repository_dataset_id: string | null;
};

export function useDatasets() {
  const [datasets, setDatasets] = React.useState<LabDataset[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const refresh = React.useCallback(async () => {
    try {
      const response = await fetch("/api/ai/lab/datasets", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        setError(payload.message ?? "Datasets could not be loaded.");
        return;
      }
      setDatasets(payload.datasets as LabDataset[]);
      setError(null);
    } catch {
      setError("Network error while loading datasets.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  return { datasets, loading, error, refresh };
}

export async function postJson<T = Record<string, unknown>>(
  url: string,
  body: unknown
): Promise<{ ok: boolean; status: number; data: T & { message?: string; ok?: boolean } }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & { message?: string; ok?: boolean };
  return { ok: response.ok && data.ok !== false, status: response.status, data };
}

export function formatBytes(bytes: number | null): string {
  if (!bytes) return "None";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function formatWhen(value: string): string {
  const date = new Date(value);
  return date.toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function numericColumns(dataset: LabDataset | null): string[] {
  return (dataset?.columns ?? []).filter((column) => column.kind === "number" || column.kind === "integer").map((column) => column.name);
}

export function textColumns(dataset: LabDataset | null): string[] {
  return (dataset?.columns ?? []).filter((column) => !["number", "integer"].includes(column.kind)).map((column) => column.name);
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      {message}
    </p>
  );
}
