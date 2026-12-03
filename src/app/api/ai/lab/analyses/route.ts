import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to view analyses." }, { status: 401 });
  }
  const url = new URL(request.url);
  const datasetId = url.searchParams.get("datasetId");
  let query = context.supabase
    .from("ai_analyses")
    .select("id, dataset_id, tool, question, summary, status, model, duration_ms, created_at")
    .eq("profile_id", context.user.id)
    .order("created_at", { ascending: false })
    .limit(60);
  if (datasetId) query = query.eq("dataset_id", datasetId);
  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, analyses: data ?? [] });
}
