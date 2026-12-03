import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";
import { aiChartUpdateSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to edit charts." }, { status: 401 });
  }
  const parsed = aiChartUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Invalid chart update." }, { status: 422 });
  }

  const { data: chart } = await context.supabase
    .from("ai_charts")
    .select("id, spec, options")
    .eq("id", params.id)
    .eq("profile_id", context.user.id)
    .maybeSingle();
  if (!chart) {
    return NextResponse.json({ ok: false, message: "Chart not found." }, { status: 404 });
  }

  const update: Record<string, unknown> = {};
  if (parsed.data.title) {
    update.title = parsed.data.title;
    update.spec = { ...(chart.spec as Record<string, unknown>), title: parsed.data.title };
  }
  if (parsed.data.options) {
    update.options = { ...(chart.options as Record<string, unknown>), ...parsed.data.options };
  }
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ ok: false, message: "Nothing to update." }, { status: 400 });
  }

  const { error } = await context.supabase
    .from("ai_charts")
    .update(update)
    .eq("id", chart.id)
    .eq("profile_id", context.user.id);
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to delete charts." }, { status: 401 });
  }
  const { error } = await context.supabase
    .from("ai_charts")
    .delete()
    .eq("id", params.id)
    .eq("profile_id", context.user.id);
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
