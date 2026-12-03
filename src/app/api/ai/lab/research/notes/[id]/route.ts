import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";
import { researchNoteSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to edit notes." }, { status: 401 });
  }
  const parsed = researchNoteSchema.partial().safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Invalid note update." }, { status: 422 });
  }
  const input = parsed.data;
  const update: Record<string, unknown> = {};
  if (input.title !== undefined) update.title = input.title;
  if (input.body !== undefined) update.body = input.body;
  if (input.kind !== undefined) update.kind = input.kind;
  if (input.sourceUrl !== undefined) update.source_url = input.sourceUrl;
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ ok: false, message: "Nothing to update." }, { status: 400 });
  }
  const { data, error } = await context.supabase
    .from("research_notes")
    .update(update)
    .eq("id", params.id)
    .eq("profile_id", context.user.id)
    .select("*")
    .single();
  if (error || !data) {
    return NextResponse.json({ ok: false, message: error?.message ?? "Note not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, note: data });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to delete notes." }, { status: 401 });
  }
  const { error } = await context.supabase
    .from("research_notes")
    .delete()
    .eq("id", params.id)
    .eq("profile_id", context.user.id);
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
