import { NextResponse } from "next/server";
import { chatCompletion, isAiConfigured, resolveModel } from "@/lib/ai/openrouter";
import { analysisInterpretationSystem } from "@/lib/ai/plans";
import { type AnalysisPlan, type AnalysisResult, runAnalysis } from "@/lib/ai/engine";
import { confidenceIntervalMean, describe } from "@/lib/ai/stats";
import { numericColumn } from "@/lib/ai/dataset";
import { LabError, labContext, loadDataset, quotaExceeded, recordUsage } from "@/lib/ai/lab";
import { aiStatsSchema } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/ai/lab/statistics
 *
 * Deterministic statistics: the method and columns come from the user, the
 * numbers come from `stats.ts`. The AI only writes the plain-language
 * interpretation when requested, and only from the computed facts.
 */
export async function POST(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to run statistical analysis." }, { status: 401 });
  }
  if (quotaExceeded(context)) {
    return NextResponse.json(
      { ok: false, message: `Daily AI quota reached (${context.limit} requests).` },
      { status: 429 }
    );
  }

  const limit = checkRateLimit(`ai-stats:${context.user.id}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ ok: false, message: "Too many requests. Wait a moment." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }
  const parsed = aiStatsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid statistics request." },
      { status: 422 }
    );
  }
  const input = parsed.data;

  let loaded;
  try {
    loaded = await loadDataset(context, input.datasetId);
  } catch (error) {
    if (error instanceof LabError) {
      return NextResponse.json({ ok: false, message: error.message }, { status: error.status });
    }
    throw error;
  }
  const { table } = loaded;
  const names = new Set(table.headers);
  for (const column of [input.x, input.y, input.groupBy, ...(input.predictors ?? [])]) {
    if (column && !names.has(column)) {
      return NextResponse.json({ ok: false, message: `Column "${column}" does not exist in this dataset.` }, { status: 422 });
    }
  }

  const plan: AnalysisPlan = {
    approach: "describe",
    x: input.x ?? null,
    y: input.y ?? null,
    groupBy: input.groupBy ?? null,
    predictors: input.predictors ?? [],
    rationale: `User-selected method: ${input.method}`,
    confidenceLevel: input.confidenceLevel ?? 0.95,
  };

  let computation: AnalysisResult;
  switch (input.method) {
    case "describe":
      computation = runAnalysis(table, { ...plan, approach: "describe" });
      break;
    case "t_test":
    case "anova": {
      const groupColumn = input.groupBy ?? input.x;
      const valueColumn = input.y;
      if (!groupColumn || !valueColumn) {
        return NextResponse.json(
          { ok: false, message: "Choose a grouping column and a numeric value column." },
          { status: 422 }
        );
      }
      computation = runAnalysis(table, {
        ...plan,
        approach: "group_comparison",
        x: groupColumn,
        y: valueColumn,
      });
      break;
    }
    case "chi_square":
    case "crosstab":
      computation = runAnalysis(table, { ...plan, approach: "crosstab", x: input.x ?? null, y: input.y ?? null });
      break;
    case "correlation":
      computation = runAnalysis(table, { ...plan, approach: "correlation" });
      break;
    case "regression":
      computation = runAnalysis(table, {
        ...plan,
        approach: "regression",
        y: input.y ?? input.x ?? null,
        predictors: input.predictors ?? (input.x && input.x !== input.y ? [input.x] : []),
      });
      break;
    case "normality":
      computation = runAnalysis(table, { ...plan, approach: "distribution", x: input.x ?? input.y ?? null });
      break;
    case "outliers":
      computation = runAnalysis(table, { ...plan, approach: "outliers", x: input.x ?? input.y ?? null });
      break;
    case "time_series":
      computation = runAnalysis(table, { ...plan, approach: "time_series", y: input.y ?? input.x ?? null });
      break;
    case "missing_values":
      computation = runAnalysis(table, { ...plan, approach: "missing_values" });
      break;
    case "confidence_interval": {
      const column = input.x ?? input.y;
      if (!column) {
        return NextResponse.json({ ok: false, message: "Choose a numeric column." }, { status: 422 });
      }
      const values = numericColumn(table, column);
      const stats = describe(values);
      const interval = confidenceIntervalMean(values, input.confidenceLevel ?? 0.95);
      if (!stats || !interval) {
        return NextResponse.json({ ok: false, message: `"${column}" does not contain enough numeric values.` }, { status: 422 });
      }
      computation = {
        approach: "describe",
        plan,
        rowsAnalysed: stats.n,
        columnsUsed: [column],
        metrics: [
          { label: "n", value: String(stats.n), hint: null },
          { label: "Mean", value: stats.mean.toFixed(3), hint: null },
          { label: "Std dev", value: stats.standardDeviation.toFixed(3), hint: null },
          { label: "Standard error", value: stats.standardError.toFixed(3), hint: null },
          { label: "Lower bound", value: interval.lower.toFixed(3), hint: null },
          { label: "Upper bound", value: interval.upper.toFixed(3), hint: null },
          { label: "Confidence level", value: `${(interval.level * 100).toFixed(0)}%`, hint: null },
        ],
        tables: [
          {
            title: `Confidence interval for the mean of ${column}`,
            columns: ["Measure", "Value"],
            rows: [
              ["Sample size", stats.n],
              ["Mean", stats.mean],
              ["Standard deviation", stats.standardDeviation],
              ["Margin of error", interval.margin],
              ["Lower bound", interval.lower],
              ["Upper bound", interval.upper],
            ],
          },
        ],
        warnings: stats.n < 30 ? ["Small sample: the interval assumes approximate normality."] : [],
        facts: `${column}: n=${stats.n}, mean=${stats.mean.toFixed(3)}, sd=${stats.standardDeviation.toFixed(3)}, ${(interval.level * 100).toFixed(0)}% CI [${interval.lower.toFixed(3)}, ${interval.upper.toFixed(3)}].`,
        chart: null,
        raw: { interval, stats },
      };
      break;
    }
    default:
      return NextResponse.json({ ok: false, message: "Unsupported method." }, { status: 422 });
  }

  if (computation.metrics.length === 0 && computation.tables.length === 0) {
    return NextResponse.json(
      { ok: false, message: computation.warnings[0] ?? "That test could not be computed for these columns." },
      { status: 422 }
    );
  }

  let summary: string | null = null;
  let interpretationError: string | null = null;
  const model = resolveModel(input.model);
  const wantsInterpretation = input.interpret ?? true;

  if (wantsInterpretation && isAiConfigured()) {
    const reply = await chatCompletion(
      [
        {
          role: "user",
          content: [
            `The user ran a ${input.method} analysis on their dataset.`,
            `COMPUTED RESULTS (the only numbers you may cite):`,
            computation.facts,
            computation.warnings.length > 0 ? `WARNINGS:\n${computation.warnings.join("\n")}` : "",
            "Explain the result, its assumptions and its limitations in under 200 words.",
          ].filter(Boolean).join("\n"),
        },
      ],
      { system: analysisInterpretationSystem(), model, maxTokens: 800, temperature: 0.2 }
    );
    if (reply.ok) {
      summary = reply.content.trim();
      await recordUsage(context, {
        tool: "statistics",
        model: reply.model,
        status: "ok",
        promptTokens: reply.promptTokens,
        completionTokens: reply.completionTokens,
        latencyMs: reply.latencyMs,
        costUsd: reply.costUsd,
      });
    } else {
      interpretationError = reply.message;
    }
  }

  const { data: saved } = await context.supabase
    .from("ai_analyses")
    .insert({
      workspace_id: context.workspaceId,
      profile_id: context.user.id,
      dataset_id: input.datasetId,
      tool: "statistics",
      question: `${input.method}${input.x ? ` · ${input.x}` : ""}${input.y ? ` vs ${input.y}` : ""}`,
      plan: { method: input.method, columns: { x: input.x, y: input.y, groupBy: input.groupBy } },
      results: {
        metrics: computation.metrics,
        tables: computation.tables,
        warnings: computation.warnings,
        facts: computation.facts,
        chart: computation.chart,
        raw: computation.raw,
        summary,
      },
      summary,
      model: summary ? model : null,
      status: "completed",
    })
    .select("id")
    .single();

  return NextResponse.json({
    ok: true,
    analysisId: saved?.id ?? null,
    method: input.method,
    metrics: computation.metrics,
    tables: computation.tables,
    warnings: computation.warnings,
    chart: computation.chart,
    facts: computation.facts,
    summary,
    interpretationError,
    rowsAnalysed: computation.rowsAnalysed,
  });
}
