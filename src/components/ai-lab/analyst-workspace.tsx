"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { BookmarkPlus, History, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DatasetPicker, DatasetSummary } from "./dataset-picker";
import { ResultView, type ComputedResult } from "./result-view";
import { ErrorNote, formatWhen, postJson, useDatasets } from "./use-lab";

type AnalysisSummary = { id: string; question: string | null; tool: string; summary: string | null; created_at: string };

const SUGGESTIONS = [
  "Summarise this dataset and flag data quality issues.",
  "Which variables are most strongly correlated?",
  "Compare the average of the main numeric measure across the main categories.",
  "Is there a significant relationship between the two most important categorical variables?",
  "Find outliers in the main numeric column and explain them.",
];

export function AnalystWorkspace({ models }: { models: { id: string; label: string; isDefault: boolean }[] }) {
  const params = useSearchParams();
  const { datasets } = useDatasets();
  const [datasetId, setDatasetId] = React.useState<string | null>(params.get("dataset"));
  const [question, setQuestion] = React.useState("");
  const [model, setModel] = React.useState(models.find((option) => option.isDefault)?.id ?? models[0]?.id ?? "");
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<(ComputedResult & { analysisId?: string }) | null>(null);
  const [history, setHistory] = React.useState<AnalysisSummary[]>([]);
  const [savedChart, setSavedChart] = React.useState(false);

  const dataset = datasets.find((entry) => entry.id === datasetId) ?? null;

  React.useEffect(() => {
    if (!datasetId && datasets.length > 0) setDatasetId(datasets[0].id);
  }, [datasets, datasetId]);

  const loadHistory = React.useCallback(async () => {
    if (!datasetId) return;
    const response = await fetch(`/api/ai/lab/analyses?datasetId=${datasetId}`, { cache: "no-store" });
    const payload = await response.json();
    if (payload.ok) setHistory(payload.analyses as AnalysisSummary[]);
  }, [datasetId]);

  React.useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  async function analyse(text?: string) {
    const prompt = (text ?? question).trim();
    if (!datasetId) {
      setError("Choose a dataset first.");
      return;
    }
    if (prompt.length < 8) {
      setError("Ask a specific question about the dataset.");
      return;
    }
    setRunning(true);
    setError(null);
    setResult(null);
    setSavedChart(false);
    const { ok, data } = await postJson<{
      analysisId: string | null;
      metrics: ComputedResult["metrics"];
      tables: ComputedResult["tables"];
      warnings: string[];
      chart: ComputedResult["chart"];
      summary: string | null;
      facts: string;
      interpretationError: string | null;
      rowsAnalysed: number;
      model: string;
    }>("/api/ai/lab/analyse", { datasetId, question: prompt, model });
    setRunning(false);
    if (!ok) {
      setError(data.message ?? "The analysis failed.");
      return;
    }
    setQuestion(prompt);
    setResult({
      analysisId: data.analysisId ?? undefined,
      metrics: data.metrics ?? [],
      tables: data.tables ?? [],
      warnings: data.warnings ?? [],
      chart: data.chart ?? null,
      summary: data.summary,
      facts: data.facts,
      interpretationError: data.interpretationError,
      rowsAnalysed: data.rowsAnalysed,
      model: data.model,
    });
    void loadHistory();
  }

  async function openAnalysis(id: string) {
    setError(null);
    const response = await fetch(`/api/ai/lab/analyses/${id}`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      setError(payload.message ?? "That analysis could not be loaded.");
      return;
    }
    const results = payload.analysis.results as {
      metrics?: ComputedResult["metrics"];
      tables?: ComputedResult["tables"];
      warnings?: string[];
      chart?: ComputedResult["chart"];
      summary?: string | null;
      rowsAnalysed?: number;
    };
    setQuestion(payload.analysis.question ?? "");
    setResult({
      analysisId: payload.analysis.id,
      metrics: results.metrics ?? [],
      tables: results.tables ?? [],
      warnings: results.warnings ?? [],
      chart: results.chart ?? null,
      summary: results.summary ?? null,
      rowsAnalysed: results.rowsAnalysed,
      model: payload.analysis.model,
    });
  }

  async function saveChart() {
    if (!result?.analysisId) return;
    const { ok, data } = await postJson<{ chartId: string }>("/api/ai/lab/charts", { analysisId: result.analysisId });
    if (ok) setSavedChart(true);
    else setError(data.message ?? "The chart could not be saved.");
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_180px]">
            <DatasetPicker datasets={datasets} value={datasetId} onChange={setDatasetId} />
            <label className="block text-xs font-medium text-slate-600">
              Model
              <select
                value={model}
                onChange={(event) => setModel(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {models.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-3">
            <DatasetSummary dataset={dataset} />
          </div>
          <div className="mt-3">
            <Textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              rows={3}
              placeholder="e.g. Analyse the relationship between education level and employment status."
              className="resize-none"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button onClick={() => void analyse()} disabled={running || !datasetId} className="gap-2">
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {running ? "Planning, computing, interpreting…" : "Analyse"}
              </Button>
              <span className="text-[11px] text-slate-500">
                The model plans the analysis; the engine computes it; the model interprets the numbers.
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void analyse(suggestion)}
                  disabled={running || !datasetId}
                  className="rounded-full border border-slate-200 px-2.5 py-1 text-left text-[11px] text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        </section>

        <ErrorNote message={error} />

        {running ? (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
            <div className="h-4 w-1/3 animate-pulse rounded bg-slate-100" />
            <div className="h-16 animate-pulse rounded bg-slate-100" />
            <div className="h-40 animate-pulse rounded bg-slate-100" />
            <p className="text-xs text-slate-500">
              Computing from {dataset?.row_count.toLocaleString()} rows. This usually takes a few seconds.
            </p>
          </div>
        ) : null}

        {result ? (
          <section className="space-y-3">
            {result.chart && result.analysisId ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-600">Save this chart to your Visualisation Studio library.</p>
                <Button variant="outline" size="sm" onClick={() => void saveChart()} disabled={savedChart} className="gap-1.5">
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  {savedChart ? "Saved" : "Save chart"}
                </Button>
              </div>
            ) : null}
            <ResultView result={result} />
          </section>
        ) : null}

        {!result && !running ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
            Ask a question about the selected dataset. Answers are computed, not guessed.
          </p>
        ) : null}
      </div>

      <aside className="rounded-xl border border-slate-200 bg-white p-3">
        <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <History className="h-3.5 w-3.5" /> Saved analyses
        </h3>
        {history.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">Analyses you run are saved here with their computed results.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {history.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => void openAnalysis(entry.id)}
                  className="block w-full rounded-md px-2 py-1.5 text-left text-xs text-slate-600 hover:bg-slate-50"
                >
                  <span className="line-clamp-2 font-medium text-slate-800">{entry.question ?? entry.tool}</span>
                  <span className="text-[11px] text-slate-400">{formatWhen(entry.created_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
