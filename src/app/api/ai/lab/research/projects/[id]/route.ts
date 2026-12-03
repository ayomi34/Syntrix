import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";
import { researchProjectSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function ownedProject(id: string) {
  const context = await labContext();
  if (!context) return { context: null, project: null } as const;
  const { data } = await context.supabase
    .from("research_projects")
    .select("*")
    .eq("id", id)
    .eq("profile_id", context.user.id)
    .maybeSingle();
  return { context, project: data } as const;
}

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const { context, project } = await ownedProject(params.id);
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to open projects." }, { status: 401 });
  }
  if (!project) {
    return NextResponse.json({ ok: false, message: "Project not found." }, { status: 404 });
  }
  const { data: notes } = await context.supabase
    .from("research_notes")
    .select("*")
    .eq("project_id", project.id)
    .order("created_at", { ascending: false });
  return NextResponse.json({ ok: true, project, notes: notes ?? [] });
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const { context, project } = await ownedProject(params.id);
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to edit projects." }, { status: 401 });
  }
  if (!project) {
    return NextResponse.json({ ok: false, message: "Project not found." }, { status: 404 });
  }
  const parsed = researchProjectSchema.partial().safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Invalid project update." }, { status: 422 });
  }
  const input = parsed.data;
  const update: Record<string, unknown> = {};
  if (input.title !== undefined) update.title = input.title;
  if (input.description !== undefined) update.description = input.description;
  if (input.researchQuestion !== undefined) update.research_question = input.researchQuestion;
  if (input.objectives !== undefined) update.objectives = input.objectives;
  if (input.status !== undefined) update.status = input.status;
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ ok: false, message: "Nothing to update." }, { status: 400 });
  }
  const { data, error } = await context.supabase
    .from("research_projects")
    .update(update)
    .eq("id", project.id)
    .eq("profile_id", context.user.id)
    .select("*")
    .single();
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, project: data });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const { context, project } = await ownedProject(params.id);
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to delete projects." }, { status: 401 });
  }
  if (!project) {
    return NextResponse.json({ ok: false, message: "Project not found." }, { status: 404 });
  }
  const { error } = await context.supabase
    .from("research_projects")
    .delete()
    .eq("id", project.id)
    .eq("profile_id", context.user.id);
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
