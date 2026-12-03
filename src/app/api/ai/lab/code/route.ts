import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";
import { aiSaveCodeSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to view saved code." }, { status: 401 });
  }
  const language = new URL(request.url).searchParams.get("language");
  let query = context.supabase
    .from("ai_saved_code")
    .select("*")
    .eq("profile_id", context.user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (language === "python" || language === "sql") query = query.eq("language", language);
  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, code: data ?? [] });
}

export async function POST(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to save code." }, { status: 401 });
  }
  const parsed = aiSaveCodeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid code record." },
      { status: 422 }
    );
  }
  const input = parsed.data;
  const { data, error } = await context.supabase
    .from("ai_saved_code")
    .insert({
      workspace_id: context.workspaceId,
      profile_id: context.user.id,
      language: input.language,
      title: input.title,
      code: input.code,
      notes: input.notes ?? null,
      dataset_id: input.datasetId ?? null,
    })
    .select("*")
    .single();
  if (error || !data) {
    return NextResponse.json({ ok: false, message: error?.message ?? "Could not save the code." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, savedCode: data });
}
