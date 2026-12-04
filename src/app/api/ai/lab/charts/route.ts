import { NextResponse } from "next/server";
import { chatCompletion, isAiConfigured, parseJsonObject, resolveModel } from "@/lib/ai/openrouter";
import { chartInterpretationSystem, chartPlanPrompt, chartPlanSchema } from "@/lib/ai/plans";
import { buildChart, validateChartPlan, type ChartPlan } from "@/lib/ai/engine";
import { LabError, labContext, loadDataset, quotaExceeded, recordUsage } from "@/lib/ai/lab";
import { checkRateLimit } from "@/lib/rate-limit";
import type { AiChartSpec } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to view charts." }, { status: 401 });
  }
  const { data, error } = await context.supabase
    .from("ai_charts")
    .select("id, dataset_id, analysis_id, title, chart_type, spec, data, options, created_at")
    .eq("profile_id", context.user.id)
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, charts: data ?? [] });
}

/**
 * POST /api/ai/lab/charts
 *   { datasetId, prompt }   → model chooses a chart plan, engine builds it from real rows
 *   { analysisId, title? }  → saves the chart a completed analysis already computed
 */
export async function POST(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to create charts." }, { status: 401 });
  }

  let body: { datasetId?: string; prompt?: string; analysisId?: string; title?: string; model?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }

  // Save an existing analysis chart, no AI call needed.
  if (body.analysisId) {
    const { data: analysis } = await context.supabase
      .from("ai_analyses")
      .select("id, dataset_id, results, question")
      .eq("id", body.analysisId)
      .eq("profile_id", context.user.id)
      .maybeSingle();
    if (!analysis) {
      return NextResponse.json({ ok: false, message: "Analysis not found." }, { status: 404 });
    }
    const chart = (analysis.results as { chart?: AiChartSpec } | null)?.chart;
    if (!chart) {
      return NextResponse.json({ ok: false, message: "That analysis did not produce a chart." }, { status: 422 });
    }
    const title = (body.title ?? "").trim() || chart.title;
    const { data, error } = await context.supabase
      .from("ai_charts")
      .insert({
        workspace_id: context.workspaceId,
        profile_id: context.user.id,
        dataset_id: analysis.dataset_id,
        analysis_id: analysis.id,
        title,
        chart_type: chart.chartType,
        spec: { ...chart, title },
        data: { series: chart.series },
        options: {},
      })
      .select("id")
      .single();
    if (error) {
      return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, chartId: data.id, spec: { ...chart, title }, summary: null });
  }

  if (!body.datasetId || !body.prompt) {
    return NextResponse.json({ ok: false, message: "Choose a dataset and describe the chart." }, { status: 422 });
  }
  if (!isAiConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Natural-language chart generation is temporarily unavailable. Use the Statistics tab for direct histograms and box plots.",
      },
      { status: 503 }
    );
  }

  const rate = checkRateLimit(`ai-chart:${context.user.id}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ ok: false, message: "Too many chart requests. Wait a moment." }, { status: 429 });
  }
  if (quotaExceeded(context)) {
    return NextResponse.json({ ok: false, message: `Daily AI quota reached (${context.limit} requests).` }, { status: 429 });
  }

  let loaded;
  try {
    loaded = await loadDataset(context, body.datasetId);
  } catch (error) {
    if (error instanceof LabError) {
      return NextResponse.json({ ok: false, message: error.message }, { status: error.status });
    }
    throw error;
  }

  const model = resolveModel(body.model);
  const planReply = await chatCompletion(
    [{ role: "user", content: chartPlanPrompt(loaded.schemaDescription, body.prompt) }],
    { model, json: true, temperature: 0.1, maxTokens: 500 }
  );
  if (!planReply.ok) {
    await recordUsage(context, { tool: "visualisation", model, status: "error" });
    return NextResponse.json({ ok: false, message: planReply.message }, { status: planReply.status });
  }

  const planCandidate = chartPlanSchema.safeParse(parseJsonObject(planReply.content));
  if (!planCandidate.success) {
    await recordUsage(context, { tool: "visualisation", model, status: "error" });
    return NextResponse.json(
      { ok: false, message: "The model did not return a usable chart specification. Try rephrasing the request." },
      { status: 422 }
    );
  }

  const columns = loaded.table.headers.map((header) => ({ name: header, kind: "text" }));
  const planProblems = validateChartPlan(planCandidate.data as ChartPlan, columns);
  if (planProblems.length > 0) {
    await recordUsage(context, { tool: "visualisation", model, status: "error" });
    return NextResponse.json({ ok: false, message: planProblems.join(" ") }, { status: 422 });
  }

  let built;
  try {
    built = buildChart(loaded.table, planCandidate.data as ChartPlan);
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "The chart could not be built." },
      { status: 422 }
    );
  }

  const description = await chatCompletion(
    [
      {
        role: "user",
        content: [
          `USER REQUEST: ${body.prompt}`,
          `CHART: ${built.spec.title} (${built.spec.chartType})`,
          `SERIES SUMMARY: ${built.spec.series
            .map((series) => `${series.name}: ${series.points.slice(0, 12).map((point) => `${point.label}=${Number(point.y.toFixed(3))}`).join(", ")}`)
            .join(" | ")}`,
          "Caveats computed by the engine: " + (built.warnings.join(" ") || "none"),
        ].join("\n"),
      },
    ],
    { system: chartInterpretationSystem(), model, maxTokens: 350, temperature: 0.3 }
  );

  const summary = description.ok ? description.content.trim() : null;

  const { data, error } = await context.supabase
    .from("ai_charts")
    .insert({
      workspace_id: context.workspaceId,
      profile_id: context.user.id,
      dataset_id: body.datasetId,
      title: built.spec.title,
      chart_type: built.spec.chartType,
      spec: built.spec,
      data: { series: built.spec.series },
      options: {},
    })
    .select("id")
    .single();

  await recordUsage(context, {
    tool: "visualisation",
    model,
    status: "ok",
    promptTokens: planReply.promptTokens + (description.ok ? description.promptTokens : 0),
    completionTokens: planReply.completionTokens + (description.ok ? description.completionTokens : 0),
    latencyMs: planReply.latencyMs + (description.ok ? description.latencyMs : 0),
    costUsd: (planReply.costUsd ?? 0) + (description.ok ? (description.costUsd ?? 0) : 0) || null,
  });

  if (error) {
    return NextResponse.json(
      { ok: false, message: `The chart was built but could not be saved: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    chartId: data?.id ?? null,
    spec: built.spec,
    warnings: built.warnings,
    summary,
    descriptionError: description.ok ? null : description.message,
    model,
  });
}
