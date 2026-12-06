"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Play, Sigma } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatasetPicker, DatasetSummary } from "./dataset-picker";
import { ResultView, type ComputedResult } from "./result-view";
import { ErrorNote, numericColumns, postJson, textColumns, useDatasets } from "./use-lab";

const METHODS = [
  { key: "describe", label: "Descriptive statistics", needs: "none" },
  { key: "confidence_interval", label: "Confidence interval for a mean", needs: "numeric" },
  { key: "t_test", label: "t test (two groups)", needs: "groups" },
  { key: "anova", label: "One way ANOVA", needs: "groups" },
  { key: "chi_square", label: "Chi square test of independence", needs: "categorical2" },
  { key: "crosstab", label: "Cross tabulation + chi square", needs: "categorical2" },
  { key: "correlation", label: "Correlation matrix", needs: "none" },
  { key: "regression", label: "Linear regression (OLS)", needs: "regression" },
  { key: "normality", label: "Distribution + normality", needs: "numeric" },
  { key: "outliers", label: "Outlier detection (IQR)", needs: "numeric" },
  { key: "time_series", label: "Time series trend", needs: "numeric" },
  { key: "missing_values", label: "Missing data audit", needs: "none" },
] as const;

type MethodKey = (typeof METHODS)[number]["key"];

export function StatisticsWorkbench({ models }: { models: { id: string; label: string; isDefault: boolean }[] }) {
  const params = useSearchParams();
  const { datasets } = useDatasets();
  const [datasetId, setDatasetId] = React.useState<string | null>(params.get("dataset"));
  const [method, setMethod] = React.useState<MethodKey>("describe");
  const [x, setX] = React.useState("");
  const [y, setY] = React.useState("");
  const [groupBy, setGroupBy] = React.useState("");
  const [predictors, setPredictors] = React.useState<string[]>([]);
  const [level, setLevel] = React.useState(0.95);
  const [interpret, setInterpret] = React.useState(true);
  const [model, setModel] = React.useState(models.find((option) => option.isDefault)?.id ?? models[0]?.id ?? "");
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<ComputedResult | null>(null);

  const dataset = datasets.find((entry) => entry.id === datasetId) ?? null;
  const numeric = numericColumns(dataset);
  const categorical = textColumns(dataset);
  const needs = METHODS.find((entry) => entry.key === method)?.needs;

  React.useEffect(() => {
    if (!datasetId && datasets.length > 0) setDatasetId(datasets[0].id);
  }, [datasets, datasetId]);

  React.useEffect(() => {
    setX("");
    setY("");
    setGroupBy("");
    setPredictors([]);
    setResult(null);
    setError(null);
  }, [datasetId, method]);

  async function run() {
    if (!datasetId) {
      setError("Choose a dataset first.");
      return;
    }
    setRunning(true);
    setError(null);
    setResult(null);
    const { ok, data } = await postJson<ComputedResult & Record<string, unknown>>("/api/ai/lab/statistics", {
      datasetId,
      method,
      x: x || null,
      y: y || null,
      groupBy: method === "t_test" || method === "anova" ? groupBy || x : null,
      predictors,
      confidenceLevel: level,
      interpret,
      model,
    });
    setRunning(false);
    if (!ok) {
      setError(data.message ?? "The analysis could not be run.");
      return;
    }
    setResult({
      metrics: (data.metrics as ComputedResult["metrics"]) ?? [],
      tables: (data.tables as ComputedResult["tables"]) ?? [],
      warnings: data.warnings ?? [],
      chart: data.chart ?? null,
      summary: data.summary ?? null,
      facts: data.facts,
      interpretationError: data.interpretationError ?? null,
      rowsAnalysed: data.rowsAnalysed,
      model: data.model ?? null,
    });
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <DatasetPicker datasets={datasets} value={datasetId} onChange={setDatasetId} />
          <label className="block text-xs font-medium text-slate-600">
            Method
            <select
              value={method}
              onChange={(event) => setMethod(event.target.value as MethodKey)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {METHODS.map((entry) => (
                <option key={entry.key} value={entry.key}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>

          {(needs === "groups" || needs === "categorical2") && (
            <label className="block text-xs font-medium text-slate-600">
              {needs === "groups" ? "Grouping column" : "Row variable"}
              <select
                value={x}
                onChange={(event) => setX(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select…</option>
                {(needs === "groups" ? textColumns(dataset) : [...categorical, ...numeric]).map((column) => (
                  <option key={column} value={column}>
                    {column}
                  </option>
                ))}
              </select>
            </label>
          )}

          {needs === "groups" && (
            <label className="block text-xs font-medium text-slate-600">
              Numeric column
              <select
                value={y}
                onChange={(event) => setY(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select…</option>
                {numeric.map((column) => (
                  <option key={column} value={column}>
                    {column}
                  </option>
                ))}
              </select>
            </label>
          )}

          {needs === "categorical2" && (
            <label className="block text-xs font-medium text-slate-600">
              Column variable
              <select
                value={y}
                onChange={(event) => setY(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select…</option>
                {(categorical.length > 0 ? categorical : numeric).map((column) => (
                  <option key={column} value={column}>
                    {column}
                  </option>
                ))}
              </select>
            </label>
          )}

          {["numeric", "regression"].includes(String(needs)) && (
            <label className="block text-xs font-medium text-slate-600">
              {needs === "regression" ? "Response column" : "Numeric column"}
              <select
                value={needs === "regression" ? y : x}
                onChange={(event) => (needs === "regression" ? setY(event.target.value) : setX(event.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select…</option>
                {numeric.map((column) => (
                  <option key={column} value={column}>
                    {column}
                  </option>
                ))}
              </select>
            </label>
          )}

          {needs === "numeric" && method === "confidence_interval" && (
            <label className="block text-xs font-medium text-slate-600">
              Confidence level
              <select
                value={level}
                onChange={(event) => setLevel(Number(event.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value={0.9}>90%</option>
                <option value={0.95}>95%</option>
                <option value={0.99}>99%</option>
              </select>
            </label>
          )}

          <label className="block text-xs font-medium text-slate-600">
            Interpretation model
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

        {needs === "regression" ? (
          <div className="mt-3">
            <p className="text-xs font-medium text-slate-600">Predictors (choose up to 4)</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {numeric
                .filter((column) => column !== y)
                .map((column) => {
                  const checked = predictors.includes(column);
                  return (
                    <label
                      key={column}
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs ${
                        checked ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-600"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        onChange={() =>
                          setPredictors((current) =>
                            checked ? current.filter((entry) => entry !== column) : [...current, column].slice(0, 4)
                          )
                        }
                      />
                      {column}
                    </label>
                  );
                })}
            </div>
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button onClick={() => void run()} disabled={running || !datasetId} className="gap-2">
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {running ? "Computing…" : "Run analysis"}
          </Button>
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" checked={interpret} onChange={(event) => setInterpret(event.target.checked)} />
            Add AI interpretation of the computed output
          </label>
        </div>
        <div className="mt-3">
          <DatasetSummary dataset={dataset} />
        </div>
      </section>

      <ErrorNote message={error} />

      {result ? (
        <ResultView result={result} />
      ) : (
        <p className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center text-sm text-slate-500">
          <Sigma className="h-4 w-4" /> Choose a method and run it. Results are computed from the selected columns.
        </p>
      )}
    </div>
  );
}
