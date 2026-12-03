import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to view conversations." }, { status: 401 });
  }
  const tool = new URL(request.url).searchParams.get("tool");
  let query = context.supabase
    .from("ai_conversations")
    .select("id, title, tool, dataset_id, model, is_archived, created_at, updated_at")
    .eq("profile_id", context.user.id)
    .eq("is_archived", false)
    .order("updated_at", { ascending: false })
    .limit(40);
  if (tool) query = query.eq("tool", tool);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, conversations: data ?? [] });
}
