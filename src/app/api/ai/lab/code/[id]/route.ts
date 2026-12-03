import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to delete saved code." }, { status: 401 });
  }
  const { error } = await context.supabase
    .from("ai_saved_code")
    .delete()
    .eq("id", params.id)
    .eq("profile_id", context.user.id);
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
