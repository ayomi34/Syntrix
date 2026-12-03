import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";
import { researchNoteSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to view notes." }, { status: 401 });
  }
  const projectId = new URL(request.url).searchParams.get("projectId");
  let query = context.supabase
    .from("research_notes")
    .select("*")
    .eq("profile_id", context.user.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (projectId) query = query.eq("project_id", projectId);
  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, notes: data ?? [] });
}

export async function POST(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to save notes." }, { status: 401 });
  }
  const parsed = researchNoteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid note." },
      { status: 422 }
    );
  }
  const input = parsed.data;

  const { data: project } = await context.supabase
    .from("research_projects")
    .select("id")
    .eq("id", input.projectId)
    .eq("profile_id", context.user.id)
    .maybeSingle();
  if (!project) {
    return NextResponse.json({ ok: false, message: "Project not found." }, { status: 404 });
  }

  const { data, error } = await context.supabase
    .from("research_notes")
    .insert({
      project_id: input.projectId,
      profile_id: context.user.id,
      title: input.title,
      body: input.body,
      kind: input.kind,
      source_url: input.sourceUrl ?? null,
    })
    .select("*")
    .single();
  if (error || !data) {
    return NextResponse.json({ ok: false, message: error?.message ?? "Could not save the note." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, note: data });
}
