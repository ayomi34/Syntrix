"use client";

import * as React from "react";
import Link from "next/link";
import {
  ChevronDown,
  Database,
  Download,
  FileSpreadsheet,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBytes, formatWhen, useDatasets, type LabDataset } from "./use-lab";
import { ErrorNote } from "./use-lab";

type RepositoryDataset = {
  id: string;
  title: string;
  file_format: string | null;
  row_count: number | null;
  category: string;
};

export function DatasetManager({
  repository,
  initialRepositoryId = "",
}: {
  repository: RepositoryDataset[];
  initialRepositoryId?: string;
}) {
  const { datasets, loading, error, refresh } = useDatasets();
  const [uploading, setUploading] = React.useState(false);
  const [progress, setProgress] = React.useState<number | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [problem, setProblem] = React.useState<string | null>(null);
  const [repositoryId, setRepositoryId] = React.useState(initialRepositoryId);
  const [importing, setImporting] = React.useState(false);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const nameRef = React.useRef<HTMLInputElement>(null);
  const descriptionRef = React.useRef<HTMLInputElement>(null);

  function upload(event: React.FormEvent) {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setProblem("Choose a CSV, TSV, XLSX or XLS file first.");
      return;
    }
    setProblem(null);
    setFeedback(null);
    setUploading(true);
    setProgress(0);

    const form = new FormData();
    form.append("file", file);
    form.append("name", nameRef.current?.value.trim() || file.name.replace(/\.[^.]+$/, ""));
    if (descriptionRef.current?.value.trim()) form.append("description", descriptionRef.current.value.trim());

    const request = new XMLHttpRequest();
    request.open("POST", "/api/ai/lab/datasets");
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      setUploading(false);
      setProgress(null);
      try {
        const payload = JSON.parse(request.responseText || "{}");
        if (request.status >= 200 && request.status < 300 && payload.ok) {
          setFeedback(
            `Added "${payload.dataset.name}": ${payload.dataset.row_count.toLocaleString()} rows, ${payload.dataset.column_count} columns.`
          );
          if (fileRef.current) fileRef.current.value = "";
          if (nameRef.current) nameRef.current.value = "";
          if (descriptionRef.current) descriptionRef.current.value = "";
          void refresh();
        } else {
          setProblem(payload.message ?? "The upload was rejected.");
        }
      } catch {
        setProblem("The server returned an unreadable response.");
      }
    };
    request.onerror = () => {
      setUploading(false);
      setProgress(null);
      setProblem("Network error during upload.");
    };
    request.send(form);
  }

  async function importRepository() {
    if (!repositoryId) return;
    setImporting(true);
    setProblem(null);
    setFeedback(null);
    try {
      const response = await fetch("/api/ai/lab/datasets/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryDatasetId: repositoryId }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        setProblem(payload.message ?? "The import failed.");
        return;
      }
      setFeedback(`Imported "${payload.dataset.name}" into your workspace.`);
      setRepositoryId("");
      void refresh();
    } catch {
      setProblem("Network error during import.");
    } finally {
      setImporting(false);
    }
  }

  async function remove(dataset: LabDataset) {
    if (!window.confirm(`Delete "${dataset.name}" and its stored file? Analyses that used it are removed too.`)) return;
    const response = await fetch(`/api/ai/lab/datasets/${dataset.id}`, { method: "DELETE" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) {
      setProblem(payload.message ?? "The dataset could not be deleted.");
      return;
    }
    setFeedback(`Deleted "${dataset.name}".`);
    void refresh();
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <form onSubmit={upload} className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Upload className="h-4 w-4 text-emerald-600" /> Upload a dataset
          </h2>
          <p className="mt-1 text-xs text-slate-500">CSV, TSV, XLSX or XLS · up to 25 MB · stored privately in your workspace.</p>
          <div className="mt-3 space-y-2">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.tsv,.txt,.xlsx,.xls"
              required
              className="w-full rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs file:mr-3 file:rounded-md file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-emerald-700"
            />
            <input
              ref={nameRef}
              placeholder="Display name (optional, defaults to the file name)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              ref={descriptionRef}
              placeholder="Description (optional)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="mt-3 flex items-center gap-3">
            <Button type="submit" disabled={uploading} className="gap-2">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {uploading ? `Uploading ${progress ?? 0}%` : "Upload and profile"}
            </Button>
            {uploading ? (
              <div className="h-1.5 w-32 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progress ?? 0}%` }} />
              </div>
            ) : null}
          </div>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Import from the repository
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Copies a dataset you are allowed to read. No duplicate upload, and the repository record is untouched.
          </p>
          <div className="mt-3 space-y-2">
            <select
              value={repositoryId}
              onChange={(event) => setRepositoryId(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select a repository dataset…</option>
              {repository.map((dataset) => (
                <option key={dataset.id} value={dataset.id}>
                  {dataset.title} ({dataset.file_format ?? "file"}{dataset.row_count ? `, ${dataset.row_count.toLocaleString()} rows` : ""})
                </option>
              ))}
            </select>
            <Button type="button" variant="outline" disabled={!repositoryId || importing} onClick={() => void importRepository()} className="gap-2">
              {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Import into AI Lab
            </Button>
            {repository.length === 0 ? (
              <p className="text-xs text-slate-500">
                No downloadable repository datasets are visible to you yet.{" "}
                <Link href="/datasets" className="font-medium text-emerald-700 hover:underline">
                  Browse the repository
                </Link>
                .
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <ErrorNote message={problem} />
      {feedback ? <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{feedback}</p> : null}
      <ErrorNote message={error} />

      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your datasets</h2>
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading datasets…
          </p>
        ) : datasets.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
            No datasets yet. Upload a file above to unlock the analyst, statistics, charts, Python, SQL and reports.
          </p>
        ) : (
          datasets.map((dataset) => (
            <article key={dataset.id} className="rounded-xl border border-slate-200 bg-white shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Database className="h-4 w-4 text-emerald-600" />
                    {dataset.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {dataset.row_count.toLocaleString()} rows × {dataset.column_count} columns · {formatBytes(dataset.file_size)} ·{" "}
                    {dataset.source === "repository" ? "repository import" : "upload"} · {formatWhen(dataset.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setOpenId(openId === dataset.id ? null : dataset.id)}
                    className="gap-1"
                  >
                    Profile <ChevronDown className={`h-4 w-4 transition-transform ${openId === dataset.id ? "rotate-180" : ""}`} />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void remove(dataset)} title="Delete dataset">
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </div>
              </div>

              {openId === dataset.id ? (
                <div className="border-t border-slate-100 p-4">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-slate-500">
                        <tr>
                          <th className="px-2 py-1.5 font-medium">Column</th>
                          <th className="px-2 py-1.5 font-medium">Type</th>
                          <th className="px-2 py-1.5 font-medium">Missing</th>
                          <th className="px-2 py-1.5 font-medium">Unique</th>
                          <th className="px-2 py-1.5 font-medium">Summary</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {dataset.columns.map((column) => (
                          <tr key={column.name}>
                            <td className="px-2 py-1.5 font-medium text-slate-800">{column.name}</td>
                            <td className="px-2 py-1.5 text-slate-600">{column.kind}</td>
                            <td className="px-2 py-1.5 text-slate-600">
                              {column.missing} ({(column.missingShare * 100).toFixed(1)}%)
                            </td>
                            <td className="px-2 py-1.5 text-slate-600">{column.unique}</td>
                            <td className="px-2 py-1.5 text-slate-600">
                              {column.numeric
                                ? `min ${column.numeric.min} · mean ${column.numeric.mean.toFixed(2)} · max ${column.numeric.max}`
                                : (column.categories ?? []).slice(0, 4).map((category) => `${category.value} (${category.count})`).join(", ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      href={`/ai-lab/analyst?dataset=${dataset.id}`}
                      className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      Analyse this dataset
                    </Link>
                    <Link
                      href={`/ai-lab/statistics?dataset=${dataset.id}`}
                      className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Run statistics
                    </Link>
                    <Link
                      href={`/ai-lab/visualisation?dataset=${dataset.id}`}
                      className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Build a chart
                    </Link>
                  </div>
                </div>
              ) : null}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
