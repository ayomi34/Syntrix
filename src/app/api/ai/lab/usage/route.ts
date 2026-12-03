import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/ai/lab/usage — the caller's real usage, no estimated cost. */
export async function GET() {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to view usage." }, { status: 401 });
  }

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [{ data: today }, { data: recent }, { count: executions }, { data: datasets }] = await Promise.all([
    context.supabase
      .from("ai_usage")
      .select("tool, model, status, prompt_tokens, completion_tokens, cost_usd, created_at")
      .eq("profile_id", context.user.id)
      .gte("created_at", startOfDay.toISOString()),
    context.supabase
      .from("ai_usage")
      .select("id, tool, model, status, prompt_tokens, completion_tokens, cost_usd, latency_ms, created_at")
      .eq("profile_id", context.user.id)
      .order("created_at", { ascending: false })
      .limit(25),
    context.supabase
      .from("ai_executions")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", context.user.id),
    context.supabase
      .from("ai_datasets")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", context.user.id),
  ]);

  const rows = today ?? [];
  const byTool = new Map<string, { requests: number; promptTokens: number; completionTokens: number; costUsd: number | null }>();
  let costKnown = false;
  let totalCost = 0;
  for (const row of rows) {
    const entry = byTool.get(row.tool) ?? { requests: 0, promptTokens: 0, completionTokens: 0, costUsd: null };
    entry.requests += 1;
    entry.promptTokens += row.prompt_tokens ?? 0;
    entry.completionTokens += row.completion_tokens ?? 0;
    if (typeof row.cost_usd === "number") {
      costKnown = true;
      totalCost += Number(row.cost_usd);
      entry.costUsd = (entry.costUsd ?? 0) + Number(row.cost_usd);
    }
    byTool.set(row.tool, entry);
  }

  return NextResponse.json({
    ok: true,
    quota: {
      used: context.used,
      limit: context.limit,
      remaining: Math.max(0, context.limit - context.used),
    },
    today: {
      requests: rows.length,
      promptTokens: rows.reduce((total, row) => total + (row.prompt_tokens ?? 0), 0),
      completionTokens: rows.reduce((total, row) => total + (row.completion_tokens ?? 0), 0),
      // Only reported when the provider returned a cost; never estimated.
      costUsd: costKnown ? Number(totalCost.toFixed(6)) : null,
      byTool: [...byTool.entries()].map(([tool, entry]) => ({ tool, ...entry })),
    },
    executions: executions ?? 0,
    datasets: datasets ?? 0,
    recent: recent ?? [],
  });
}
