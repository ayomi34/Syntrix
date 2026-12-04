import { NextResponse } from "next/server";
import { chatCompletion, isAiConfigured, parseJsonObject, resolveModel } from "@/lib/ai/openrouter";
import { reportPlanSchema, reportSystemPrompt, reportSectionHeadings } from "@/lib/ai/plans";
import { describeStoredColumns } from "@/lib/ai/dataset";
import { LabError, getDataset, labContext, quotaExceeded, recordUsage } from "@/lib/ai/lab";
import { aiReportGenerateSchema } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";
import type { AiAnalysis, AiChartSpec, AiReport } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to view reports." }, { status: 401 });
  }
  const { data, error } = await context.supabase
    .from("ai_reports")
    .select("id, title, status, version, is_public, share_token, dataset_id, analysis_id, updated_at")
    .eq("profile_id", context.user.id)
    .order("updated_at", { ascending: false });
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, reports: data ?? [] });
}

/**
 * POST /api/ai/lab/reports — generate a report from stored analyses.
 *
 * The model receives the dataset profile and the computed facts of the
 * selected analyses, and is instructed to use only those numbers.
 */
export async function POST(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to generate reports." }, { status: 401 });
  }
  if (!isAiConfigured()) {
    return NextResponse.json(
      { ok: false, message: "Automated narrative report drafting is temporarily unavailable." },
      { status: 503 }
    );
  }
  if (quotaExceeded(context)) {
    return NextResponse.json({ ok: false, message: `Daily AI quota reached (${context.limit} requests).` }, { status: 429 });
  }
  const rate = checkRateLimit(`ai-report:${context.user.id}`, 5, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ ok: false, message: "Reports are rate limited. Wait a minute." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }
  const parsed = aiReportGenerateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid report request." },
      { status: 422 }
    );
  }
  const input = parsed.data;

  let dataset;
  try {
    dataset = await getDataset(context, input.datasetId);
  } catch (error) {
    if (error instanceof LabError) {
      return NextResponse.json({ ok: false, message: error.message }, { status: error.status });
    }
    throw error;
  }

  let analyses: AiAnalysis[] = [];
  if (input.analysisIds.length > 0) {
    const { data, error } = await context.supabase
      .from("ai_analyses")
      .select("*")
      .in("id", input.analysisIds)
      .eq("profile_id", context.user.id);
    if (error) {
      return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
    }
    analyses = (data ?? []) as AiAnalysis[];
    if (analyses.length !== input.analysisIds.length) {
      return NextResponse.json(
        { ok: false, message: "One or more selected analyses are no longer available." },
        { status: 422 }
      );
    }
  }

  const analysisContext = analyses
    .map((analysis, index) => {
      const results = analysis.results as {
        facts?: string;
        warnings?: string[];
        metrics?: { label: string; value: string }[];
        chart?: AiChartSpec | null;
      };
      return [
        `ANALYSIS ${index + 1}: ${analysis.question ?? "analysis"}`,
        results.facts ? results.facts.slice(0, 4000) : "",
        results.metrics?.length
          ? `KEY METRICS: ${results.metrics.map((metric) => `${metric.label}=${metric.value}`).join("; ")}`
          : "",
        results.warnings?.length ? `WARNINGS: ${results.warnings.join(" | ")}` : "",
        results.chart ? `CHART AVAILABLE: ${results.chart.title} (${results.chart.chartType})` : "",
      ].filter(Boolean).join("\n");
    })
    .join("\n\n");

  const prompt = [
    `REPORT TITLE: ${input.title}`,
    input.focus ? `FOCUS: ${input.focus}` : "",
    "",
    "DATASET PROFILE (computed):",
    describeStoredColumns(dataset),
    "",
    analysisContext || "No statistical analyses were selected. Base the report on the dataset profile only and say so in Methodology.",
    "",
    `HEADINGS TO USE: ${reportSectionHeadings.join(", ")}`,
    "Return JSON only: { title, summary, sections: [{ heading, body }] }.",
  ].filter(Boolean).join("\n");

  const model = resolveModel(input.model);
  let reply = await chatCompletion([{ role: "user", content: prompt }], {
    system: reportSystemPrompt(),
    model,
    json: true,
    temperature: 0.3,
    maxTokens: 4000,
  });
  if (!reply.ok) {
    await recordUsage(context, { tool: "report", model, status: "error" });
    return NextResponse.json({ ok: false, message: reply.message }, { status: reply.status });
  }

  let plan = reportPlanSchema.safeParse(parseJsonObject(reply.content));
  if (!plan.success) {
    const repair = await chatCompletion(
      [
        { role: "user", content: prompt },
        { role: "assistant", content: reply.content },
        {
          role: "user",
          content: "Return ONLY valid JSON with keys title, summary, sections[{heading, body}]. No markdown fences.",
        },
      ],
      { system: reportSystemPrompt(), model, json: true, temperature: 0, maxTokens: 4000 }
    );
    if (repair.ok) {
      const retried = reportPlanSchema.safeParse(parseJsonObject(repair.content));
      if (retried.success) {
        plan = retried;
        reply = repair;
      }
    }
  }

  if (!plan.success) {
    await recordUsage(context, { tool: "report", model, status: "error" });
    return NextResponse.json(
      { ok: false, message: "The report could not be structured. Try again or shorten the focus." },
      { status: 502 }
    );
  }

  const generated = plan.data;
  const reportSections = generated.sections.map((section) => ({
    heading: section.heading,
    body: section.body,
  }));

  const { data: saved, error } = await context.supabase
    .from("ai_reports")
    .insert({
      workspace_id: context.workspaceId,
      profile_id: context.user.id,
      dataset_id: input.datasetId,
      analysis_id: analyses[0]?.id ?? null,
      title: generated.title || input.title,
      status: "draft",
      sections: reportSections,
      summary: generated.summary,
      model: reply.model,
      version: 1,
    })
    .select("*")
    .single();

  if (error || !saved) {
    return NextResponse.json({ ok: false, message: `Could not save the report: ${error?.message ?? "unknown error"}` }, { status: 500 });
  }

  await context.supabase.from("ai_report_versions").insert({
    report_id: saved.id,
    version: 1,
    title: saved.title,
    sections: reportSections,
    summary: generated.summary,
    model: reply.model,
    created_by: context.user.id,
  });

  await recordUsage(context, {
    tool: "report",
    model: reply.model,
    status: "ok",
    promptTokens: reply.promptTokens,
    completionTokens: reply.completionTokens,
    latencyMs: reply.latencyMs,
    costUsd: reply.costUsd,
  });

  return NextResponse.json({ ok: true, report: saved as AiReport });
}
