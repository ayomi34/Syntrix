import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";
import { reportToDocx, reportToMarkdown } from "@/lib/ai/report-export";
import type { AiReport } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeFileName(title: string): string {
  return title.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "syntrix-report";
}

/** GET /api/ai/lab/reports/:id/export?format=md|docx */
export async function GET(request: Request, { params }: { params: { id: string } }) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to export reports." }, { status: 401 });
  }
  const { data } = await context.supabase
    .from("ai_reports")
    .select("*")
    .eq("id", params.id)
    .eq("profile_id", context.user.id)
    .maybeSingle();
  if (!data) {
    return NextResponse.json({ ok: false, message: "Report not found." }, { status: 404 });
  }
  const report = data as AiReport;
  const format = new URL(request.url).searchParams.get("format") ?? "md";
  const name = safeFileName(report.title);

  if (format === "docx") {
    const buffer = reportToDocx(report);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${name}.docx"`,
        "Content-Length": String(buffer.byteLength),
      },
    });
  }

  if (format === "md") {
    const markdown = reportToMarkdown(report);
    return new Response(markdown, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}.md"`,
      },
    });
  }

  return NextResponse.json({ ok: false, message: "Supported formats: md, docx." }, { status: 400 });
}
