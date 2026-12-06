"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, PieChart, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChartView } from "./chart-view";
import { DatasetPicker, DatasetSummary } from "./dataset-picker";
import { ErrorNote, formatWhen, postJson, useDatasets } from "./use-lab";
import type { AiChartSpec } from "@/lib/types";

type SavedChart = {
  id: string;
  title: string;
  chart_type: string;
  spec: AiChartSpec;
  data: { series: AiChartSpec["series"] };
  options: Record<string, unknown>;
  created_at: string;
};

const EXAMPLES = [
  "Bar chart of the average of the main numeric measure by the main category",
  "Histogram of the most important numeric column",
  "Correlation heatmap of all numeric columns",
  "Line chart showing the trend of the main measure",
  "Box plot of the main numeric column by category",
];

export function ChartStudio({ models }: { models: { id: string; label: string; isDefault: boolean }[] }) {
  const params = useSearchParams();
  const { datasets } = useDatasets();
  const [datasetId, setDatasetId] = React.useState<string | null>(params.get("dataset"));
  const [prompt, setPrompt] = React.useState("");
  const [model, setModel] = React.useState(models.find((option) => option.isDefault)?.id ?? models[0]?.id ?? "");
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [spec, setSpec] = React.useState<AiChartSpec | null>(null);
  const [summary, setSummary] = React.useState<string | null>(null);
  const [warnings, setWarnings] = React.useState<string[]>([]);
  const [charts, setCharts] = React.useState<SavedChart[]>([]);
  const [refreshKey, setRefreshKey] = React.useState(0);

  const dataset = datasets.find((entry) => entry.id === datasetId) ?? null;

  React.useEffect(() => {
    if (!datasetId && datasets.length > 0) setDatasetId(datasets[0].id);
  }, [datasets, datasetId]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const response = await fetch("/api/ai/lab/charts", { cache: "no-store" });
      const payload = await response.json();
      if (!cancelled && payload.ok) setCharts(payload.charts as SavedChart[]);
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  async function generate(text?: string) {
    const request = (text ?? prompt).trim();
    if (!datasetId) {
      setError("Choose a dataset first.");
      return;
    }
    if (request.length < 6) {
      setError("Describe the chart you want.");
      return;
    }
    setRunning(true);
    setError(null);
    setSpec(null);
    setSummary(null);
    setWarnings([]);
    const { ok, data } = await postJson<{ spec: AiChartSpec; summary: string | null; warnings: string[] }>(
      "/api/ai/lab/charts",
      { datasetId, prompt: request, model }
    );
    setRunning(false);
    if (!ok) {
      setError(data.message ?? "The chart could not be generated.");
      return;
    }
    setPrompt(request);
    setSpec(data.spec);
    setSummary(data.summary ?? null);
    setWarnings(data.warnings ?? []);
    setRefreshKey((key) => key + 1);
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this chart?")) return;
    await fetch(`/api/ai/lab/charts/${id}`, { method: "DELETE" });
    setRefreshKey((key) => key + 1);
  }

  async function rename(chart: SavedChart) {
    const title = window.prompt("Chart title", chart.title);
    if (!title || title === chart.title) return;
    await fetch(`/api/ai/lab/charts/${chart.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });
    setRefreshKey((key) => key + 1);
  }

  return (
    <div className="space-y-5">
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
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void generate();
            }}
            placeholder="e.g. Create a bar chart comparing unemployment rates across states."
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <Button onClick={() => void generate()} disabled={running || !datasetId} className="gap-2">
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {running ? "Building…" : "Generate chart"}
          </Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => void generate(example)}
              disabled={running || !datasetId}
              className="rounded-full border border-slate-200 px-2.5 py-1 text-left text-[11px] text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-50"
            >
              {example}
            </button>
          ))}
        </div>
        <div className="mt-3">
          <DatasetSummary dataset={dataset} />
        </div>
      </section>

      <ErrorNote message={error} />

      {spec ? (
        <section className="space-y-2">
          <ChartView spec={spec} />
          {summary ? <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm leading-6 text-slate-700">{summary}</p> : null}
          {warnings.map((warning, index) => (
            <p key={index} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {warning}
            </p>
          ))}
        </section>
      ) : null}

      <section className="space-y-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Saved charts</h3>
        {charts.length === 0 ? (
          <p className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-sm text-slate-500">
            <PieChart className="h-4 w-4" /> Charts you generate are saved here with their underlying data.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {charts.map((chart) => {
              const chartSpec: AiChartSpec = {
                ...chart.spec,
                series: chart.spec?.series ?? chart.data?.series ?? [],
              };
              return (
                <div key={chart.id} className="space-y-1">
                  <ChartView spec={chartSpec} compact />
                  <div className="flex items-center justify-between px-1 text-[11px] text-slate-500">
                    <span>
                      {chart.chart_type} · {formatWhen(chart.created_at)}
                    </span>
                    <span className="flex gap-2">
                      <button type="button" onClick={() => void rename(chart)} className="hover:text-emerald-700">
                        Rename
                      </button>
                      <button type="button" onClick={() => void remove(chart.id)} className="flex items-center gap-1 hover:text-red-600">
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
