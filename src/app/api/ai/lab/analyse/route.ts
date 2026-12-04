import { NextResponse } from "next/server";
import { chatCompletion, isAiConfigured, parseJsonObject, resolveModel } from "@/lib/ai/openrouter";
import { analystPlanPrompt, analysisInterpretationSystem, analysisPlanSchema } from "@/lib/ai/plans";
import { type AnalysisPlan, runAnalysis, validatePlan } from "@/lib/ai/engine";
import { labContext, loadDataset, quotaExceeded, recordUsage, LabError } from "@/lib/ai/lab";
import { aiAnalyseSchema } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function planFromOutput(output: {
  approach: AnalysisPlan["approach"];
  x?: string | null;
  y?: string | null;
  groupBy?: string | null;
  predictors: string[];
  rationale: string;
  confidenceLevel: number;
}): AnalysisPlan {
  return {
    approach: output.approach,
    x: output.x ?? null,
    y: output.y ?? null,
    groupBy: output.groupBy ?? null,
    predictors: output.predictors ?? [],
    rationale: output.rationale,
    confidenceLevel: output.confidenceLevel ?? 0.95,
  };
}

/**
 * POST /api/ai/lab/analyse
 *
 * Two model calls around a deterministic computation:
 *   1. the model plans which columns/approach to use,
 *   2. the engine computes from the real data,
 *   3. the model interprets the computed facts.
 */
export async function POST(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to analyse datasets." }, { status: 401 });
  }
  if (quotaExceeded(context)) {
    return NextResponse.json(
      { ok: false, message: `Daily AI quota reached (${context.limit} requests). It resets at midnight (Africa/Lagos).` },
      { status: 429 }
    );
  }

  const limit = checkRateLimit(`ai-analyse:${context.user.id}`, 8, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ ok: false, message: "Too many analyses. Wait a moment." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }
  const parsed = aiAnalyseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid analysis request." },
      { status: 422 }
    );
  }
  const input = parsed.data;

  if (!isAiConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Automated natural-language planning is temporarily unavailable. Use the Statistics and Visualisation tabs to compute directly from your dataset.",
      },
      { status: 503 }
    );
  }

  let loaded;
  try {
    loaded = await loadDataset(context, input.datasetId);
  } catch (error) {
    if (error instanceof LabError) {
      return NextResponse.json({ ok: false, message: error.message }, { status: error.status });
    }
    throw error;
  }

  const model = resolveModel(input.model);
  const started = Date.now();

  // 1 — plan
  const planPrompt = `${analystPlanPrompt(loaded.schemaDescription, input.question)}\n\nReturn JSON only.`;
  const planReply = await chatCompletion(
    [{ role: "user", content: planPrompt }],
    { model, json: true, temperature: 0.1, maxTokens: 600 }
  );

  if (!planReply.ok) {
    await recordUsage(context, { tool: "analyst", model, status: "error" });
    return NextResponse.json(
      { ok: false, message: planReply.message },
      { status: planReply.status >= 400 ? planReply.status : 502 }
    );
  }

  const schemaColumns = loaded.table.headers.map((header) => ({
    name: header,
    kind: columnKindFromTable(loaded.table, header),
  }));

  let planOutput = parseJsonObject(planReply.content);
  let plan = planOutput ? analysisPlanSchema.safeParse(planOutput) : null;
  let planProblems: string[] = [];

  if (!plan || !plan.success) {
    planProblems = plan ? plan.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) : ["The response was not valid JSON."];
  } else {
    planProblems = validatePlan(planFromOutput(plan.data), schemaColumns);
  }

  // One repair attempt with the specific problems listed.
  if (planProblems.length > 0) {
    const repair = await chatCompletion(
      [
        { role: "user", content: planPrompt },
        { role: "assistant", content: planReply.content },
        {
          role: "user",
          content: `That plan has problems:\n${planProblems.join("\n")}\nReturn corrected JSON only. Use exact column names.`,
        },
      ],
      { model, json: true, temperature: 0, maxTokens: 600 }
    );
    if (repair.ok) {
      const repaired = parseJsonObject(repair.content);
      const parsedRepair = repaired ? analysisPlanSchema.safeParse(repaired) : null;
      if (parsedRepair?.success && validatePlan(planFromOutput(parsedRepair.data), schemaColumns).length === 0) {
        plan = parsedRepair;
        planProblems = [];
      }
    }
  }

  if (!plan?.success || planProblems.length > 0) {
    await recordUsage(context, {
      tool: "analyst",
      model,
      status: "error",
      promptTokens: planReply.promptTokens,
      completionTokens: planReply.completionTokens,
    });
    return NextResponse.json(
      {
        ok: false,
        message: `The analysis plan could not be matched to this dataset: ${planProblems.join(" ")}`,
      },
      { status: 422 }
    );
  }

  const analysisPlan = planFromOutput(plan.data);
  const computation = runAnalysis(loaded.table, analysisPlan);

  if (computation.metrics.length === 0 && computation.tables.length === 0) {
    await recordUsage(context, { tool: "analyst", model, status: "error" });
    return NextResponse.json(
      {
        ok: false,
        message: computation.warnings[0] ?? "The computation produced no results for that question.",
        plan: analysisPlan,
      },
      { status: 422 }
    );
  }

  // 3 — interpret the computed facts only.
  const interpretation = await chatCompletion(
    [
      {
        role: "user",
        content: [
          `USER QUESTION: ${input.question}`,
          "",
          "COMPUTED RESULTS (from the dataset; these are the only numbers you may cite):",
          computation.facts,
          "",
          computation.warnings.length > 0 ? `DATA WARNINGS:\n${computation.warnings.join("\n")}` : "",
          "",
          `Rows analysed: ${computation.rowsAnalysed}. Columns used: ${computation.columnsUsed.join(", ") || "none"}.`,
          "",
          "Write the interpretation now.",
        ].join("\n"),
      },
    ],
    { system: analysisInterpretationSystem(), model, temperature: 0.3, maxTokens: 1200 }
  );

  const summary = interpretation.ok ? interpretation.content.trim() : null;

  const { data: saved, error } = await context.supabase
    .from("ai_analyses")
    .insert({
      workspace_id: context.workspaceId,
      profile_id: context.user.id,
      dataset_id: input.datasetId,
      conversation_id: input.conversationId ?? null,
      tool: "analyst",
      question: input.question,
      plan: analysisPlan as unknown as Record<string, unknown>,
      results: {
        metrics: computation.metrics,
        tables: computation.tables,
        warnings: computation.warnings,
        facts: computation.facts,
        chart: computation.chart,
        rowsAnalysed: computation.rowsAnalysed,
        columnsUsed: computation.columnsUsed,
        raw: computation.raw,
        summary,
      },
      summary,
      model,
      duration_ms: Date.now() - started,
      status: "completed",
    })
    .select("id, created_at")
    .single();

  if (error) {
    return NextResponse.json(
      { ok: false, message: `The analysis was computed but could not be saved: ${error.message}` },
      { status: 500 }
    );
  }

  await recordUsage(context, {
    tool: "analyst",
    model,
    status: "ok",
    promptTokens: planReply.promptTokens + (interpretation.ok ? interpretation.promptTokens : 0),
    completionTokens: planReply.completionTokens + (interpretation.ok ? interpretation.completionTokens : 0),
    latencyMs: Date.now() - started,
    costUsd:
      (planReply.costUsd ?? 0) + (interpretation.ok ? (interpretation.costUsd ?? 0) : 0) || null,
  });

  return NextResponse.json({
    ok: true,
    analysisId: saved?.id ?? null,
    plan: analysisPlan,
    metrics: computation.metrics,
    tables: computation.tables,
    warnings: computation.warnings,
    chart: computation.chart,
    facts: computation.facts,
    summary,
    interpretationError: interpretation.ok ? null : interpretation.message,
    rowsAnalysed: computation.rowsAnalysed,
    columnsUsed: computation.columnsUsed,
    model,
  });
}

function columnKindFromTable(table: { rows: Record<string, unknown>[] }, column: string): string {
  const values = table.rows.map((row) => row[column]).filter((value) => value !== null && value !== undefined && value !== "");
  if (values.length === 0) return "empty";
  const numbers = values.filter((value) => {
    const numeric = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
    return Number.isFinite(numeric) && String(value).trim() !== "";
  });
  if (numbers.length === values.length) {
    return values.every((value) => Number.isInteger(Number(value))) ? "integer" : "number";
  }
  return "text";
}
