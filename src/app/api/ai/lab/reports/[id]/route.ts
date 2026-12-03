import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { labContext } from "@/lib/ai/lab";
import { aiReportUpdateSchema } from "@/lib/validation";
import type { AiReport } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function ownedReport(id: string) {
  const context = await labContext();
  if (!context) return { context: null, report: null } as const;
  const { data } = await context.supabase
    .from("ai_reports")
    .select("*")
    .eq("id", id)
    .eq("profile_id", context.user.id)
    .maybeSingle();
  return { context, report: data as AiReport | null } as const;
}

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const { context, report } = await ownedReport(params.id);
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to open reports." }, { status: 401 });
  }
  if (!report) {
    return NextResponse.json({ ok: false, message: "Report not found." }, { status: 404 });
  }
  const { data: versions } = await context.supabase
    .from("ai_report_versions")
    .select("id, version, title, created_at, model")
    .eq("report_id", report.id)
    .order("version", { ascending: false });
  return NextResponse.json({ ok: true, report, versions: versions ?? [] });
}

/**
 * PATCH /api/ai/lab/reports/:id — edits create a new immutable version, so the
 * version history reflects every saved state rather than overwriting it.
 */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const { context, report } = await ownedReport(params.id);
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to edit reports." }, { status: 401 });
  }
  if (!report) {
    return NextResponse.json({ ok: false, message: "Report not found." }, { status: 404 });
  }

  const parsed = aiReportUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid report update." },
      { status: 422 }
    );
  }
  const input = parsed.data;

  const update: Record<string, unknown> = {};
  const contentChanged =
    (input.sections !== undefined && JSON.stringify(input.sections) !== JSON.stringify(report.sections)) ||
    (input.summary !== undefined && input.summary !== report.summary) ||
    (input.title !== undefined && input.title !== report.title);

  if (input.title !== undefined) update.title = input.title;
  if (input.sections !== undefined) update.sections = input.sections;
  if (input.summary !== undefined) update.summary = input.summary;
  if (input.status !== undefined) update.status = input.status;
  if (input.share !== undefined) {
    update.is_public = input.share;
    update.share_token = input.share
      ? report.share_token ?? randomBytes(16).toString("hex")
      : report.share_token;
  }
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ ok: false, message: "Nothing to update." }, { status: 400 });
  }
  if (contentChanged) update.version = report.version + 1;

  const { data: updated, error } = await context.supabase
    .from("ai_reports")
    .update(update)
    .eq("id", report.id)
    .eq("profile_id", context.user.id)
    .select("*")
    .single();
  if (error || !updated) {
    return NextResponse.json({ ok: false, message: error?.message ?? "Update failed." }, { status: 500 });
  }

  if (contentChanged) {
    await context.supabase.from("ai_report_versions").insert({
      report_id: report.id,
      version: updated.version,
      title: updated.title,
      sections: updated.sections,
      summary: updated.summary,
      model: updated.model,
      created_by: context.user.id,
    });
  }

  return NextResponse.json({ ok: true, report: updated });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const { context, report } = await ownedReport(params.id);
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to delete reports." }, { status: 401 });
  }
  if (!report) {
    return NextResponse.json({ ok: false, message: "Report not found." }, { status: 404 });
  }
  const { error } = await context.supabase
    .from("ai_reports")
    .delete()
    .eq("id", report.id)
    .eq("profile_id", context.user.id);
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
