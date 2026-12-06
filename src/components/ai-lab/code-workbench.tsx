"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, BookmarkPlus, Clock, Loader2, Play, Trash2, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AiChatPanel } from "./chat";
import { CodeEditor } from "./code-editor";
import { DatasetPicker, DatasetSummary } from "./dataset-picker";
import { ErrorNote, formatWhen, postJson, useDatasets } from "./use-lab";

type SavedSnippet = { id: string; title: string; code: string; language: string; created_at: string };
type Execution = {
  executionId: string | null;
  status: string;
  stdout: string;
  stderr: string;
  error: string | null;
  durationMs: number | null;
  exitCode: number | null;
  sql: { columns: string[]; rows: (string | number | null)[][]; rowCount: number; truncated: boolean } | null;
  rowsAvailable?: number;
  truncatedInput?: boolean;
};

export function CodeWorkbench({
  language,
  models,
  sandbox,
  suggestions,
  emptyState,
  placeholder,
  starter,
}: {
  language: "python" | "sql";
  models: { id: string; label: string; isDefault: boolean }[];
  sandbox: boolean;
  suggestions: string[];
  emptyState: React.ReactNode;
  placeholder: string;
  starter: string;
}) {
  const params = useSearchParams();
  const { datasets } = useDatasets();
  const [datasetId, setDatasetId] = React.useState<string | null>(params.get("dataset"));
  const [code, setCode] = React.useState(starter);
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [execution, setExecution] = React.useState<Execution | null>(null);
  const [snippets, setSnippets] = React.useState<SavedSnippet[]>([]);
  const [savedNote, setSavedNote] = React.useState<string | null>(null);

  const dataset = datasets.find((entry) => entry.id === datasetId) ?? null;

  React.useEffect(() => {
    if (!datasetId && datasets.length > 0) setDatasetId(datasets[0].id);
  }, [datasets, datasetId]);

  const loadSnippets = React.useCallback(async () => {
    const response = await fetch(`/api/ai/lab/code?language=${language}`, { cache: "no-store" });
    const payload = await response.json();
    if (payload.ok) setSnippets(payload.code as SavedSnippet[]);
  }, [language]);

  React.useEffect(() => {
    void loadSnippets();
  }, [loadSnippets]);

  async function run() {
    if (!code.trim()) {
      setError("Write or generate some code first.");
      return;
    }
    setRunning(true);
    setError(null);
    setExecution(null);
    const { ok, data, status } = await postJson<Execution>("/api/ai/lab/execute", {
      language,
      code,
      datasetId,
    });
    setRunning(false);
    if (status === 503) {
      setError(data.message ?? "Execution is not configured on this deployment.");
      return;
    }
    if (!ok && !data.error) {
      setError(data.message ?? "Execution failed.");
      return;
    }
    setExecution(data);
  }

  async function save() {
    const title = window.prompt("Name this snippet", language === "python" ? "Python analysis" : "SQL query");
    if (!title) return;
    const { ok, data } = await postJson<{ message?: string }>("/api/ai/lab/code", {
      language,
      title,
      code,
      datasetId,
    });
    if (!ok) {
      setError(data.message ?? "The snippet could not be saved.");
      return;
    }
    setSavedNote("Snippet saved to your library.");
    void loadSnippets();
  }

  async function removeSnippet(id: string) {
    await fetch(`/api/ai/lab/code/${id}`, { method: "DELETE" });
    void loadSnippets();
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <DatasetPicker
            datasets={datasets}
            value={datasetId}
            onChange={setDatasetId}
            allowNone={language === "sql" ? false : true}
            label={language === "sql" ? "Dataset (queries run against its rows)" : "Dataset (attached as dataset.csv)"}
          />
          <p
            className={`rounded-lg px-3 py-2 text-xs ${
              sandbox ? "bg-emerald-50 text-emerald-800" : "border border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            {sandbox
              ? language === "sql"
                ? "Sandbox online · read only SQLite"
                : "Sandbox online · isolated Python"
              : "Sandbox not deployed · execution disabled"}
          </p>
        </div>
        <div className="mt-2">
          <DatasetSummary dataset={dataset} />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AiChatPanel
          tool={language}
          datasetId={datasetId}
          models={models}
          suggestions={suggestions}
          placeholder={placeholder}
          emptyState={emptyState}
        />

        <div className="space-y-2">
          <CodeEditor value={code} onChange={setCode} language={language} height={320} />
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void run()} disabled={running} className="gap-2">
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {running ? "Running…" : "Run"}
            </Button>
            <Button variant="outline" onClick={() => void save()} className="gap-2">
              <BookmarkPlus className="h-4 w-4" /> Save snippet
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setCode(starter);
                setExecution(null);
              }}
            >
              Reset
            </Button>
          </div>
          {savedNote ? <p className="text-xs text-emerald-700">{savedNote}</p> : null}

          <ErrorNote message={error} />

          {execution ? (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
              <p className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <Clock className="h-3.5 w-3.5" />
                {execution.status}
                {execution.durationMs !== null ? ` · ${execution.durationMs} ms` : ""}
                {execution.exitCode !== null ? ` · exit ${execution.exitCode}` : ""}
              </p>
              {execution.error ? (
                <p className="flex items-start gap-2 rounded bg-red-50 px-2 py-1.5 font-mono text-[11px] text-red-700">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {execution.error}
                </p>
              ) : null}
              {execution.stdout ? (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">stdout</p>
                  <pre className="max-h-56 overflow-auto rounded bg-slate-950 p-2 font-mono text-[11px] leading-5 text-emerald-100">
                    {execution.stdout}
                  </pre>
                </div>
              ) : null}
              {execution.stderr ? (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">stderr</p>
                  <pre className="max-h-40 overflow-auto rounded bg-slate-950 p-2 font-mono text-[11px] leading-5 text-amber-200">
                    {execution.stderr}
                  </pre>
                </div>
              ) : null}
              {execution.sql ? (
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {execution.sql.rowCount} row{execution.sql.rowCount === 1 ? "" : "s"}
                    {execution.sql.truncated ? " (truncated)" : ""}
                  </p>
                  <div className="max-h-72 overflow-auto rounded border border-slate-200">
                    <table className="w-full text-left text-[11px]">
                      <thead className="sticky top-0 bg-slate-50 text-slate-500">
                        <tr>
                          {execution.sql.columns.map((column, index) => (
                            <th key={`${column}-${index}`} className="whitespace-nowrap px-2 py-1.5 font-medium">
                              {column}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {execution.sql.rows.map((row, rowIndex) => (
                          <tr key={rowIndex}>
                            {row.map((cell, cellIndex) => (
                              <td key={cellIndex} className="whitespace-nowrap px-2 py-1 text-slate-700">
                                {cell === null ? "NULL" : String(cell)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {execution.truncatedInput ? (
                    <p className="text-[11px] text-slate-500">
                      Only the first rows were sent to the sandbox ({execution.rowsAvailable?.toLocaleString()} available).
                    </p>
                  ) : null}
                </div>
              ) : null}
              {execution.status === "unavailable" ? (
                <p className="text-[11px] text-slate-500">
                  See <code className="rounded bg-slate-100 px-1">python/README.md</code> for deployment steps.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <section className="space-y-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
          <Wrench className="h-3.5 w-3.5" /> Saved {language} snippets
        </h3>
        {snippets.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-sm text-slate-500">
            Save snippets to reuse them across sessions.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {snippets.map((snippet) => (
              <li key={snippet.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <button type="button" onClick={() => setCode(snippet.code)} className="min-w-0 text-left">
                  <span className="block truncate text-sm font-medium text-slate-800">{snippet.title}</span>
                  <span className="text-[11px] text-slate-500">{formatWhen(snippet.created_at)}</span>
                </button>
                <Button variant="ghost" size="sm" onClick={() => void removeSnippet(snippet.id)} title="Delete snippet">
                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
