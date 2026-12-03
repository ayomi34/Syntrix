import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to open analyses." }, { status: 401 });
  }
  const { data, error } = await context.supabase
    .from("ai_analyses")
    .select("*")
    .eq("id", params.id)
    .eq("profile_id", context.user.id)
    .maybeSingle();
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ ok: false, message: "Analysis not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, analysis: data });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to delete analyses." }, { status: 401 });
  }
  const { error } = await context.supabase
    .from("ai_analyses")
    .delete()
    .eq("id", params.id)
    .eq("profile_id", context.user.id);
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
