import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";
import { researchProjectSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to view research projects." }, { status: 401 });
  }
  const { data, error } = await context.supabase
    .from("research_projects")
    .select("*")
    .eq("profile_id", context.user.id)
    .order("updated_at", { ascending: false });
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, projects: data ?? [] });
}

export async function POST(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to create research projects." }, { status: 401 });
  }
  const parsed = researchProjectSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid project details." },
      { status: 422 }
    );
  }
  const input = parsed.data;
  const { data, error } = await context.supabase
    .from("research_projects")
    .insert({
      workspace_id: context.workspaceId,
      profile_id: context.user.id,
      title: input.title,
      description: input.description ?? null,
      research_question: input.researchQuestion ?? null,
      objectives: input.objectives,
      status: input.status,
    })
    .select("*")
    .single();
  if (error || !data) {
    return NextResponse.json({ ok: false, message: error?.message ?? "Could not create the project." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, project: data });
}
