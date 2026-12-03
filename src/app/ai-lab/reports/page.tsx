import type { Metadata } from "next";
import { ReportsWorkspace } from "@/components/ai-lab/reports-workspace";
import { modelsForClient } from "@/lib/ai/openrouter";
import { requireSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Report generator" };
export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  await requireSession();
  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Report generator</h2>
        <p className="text-sm text-slate-600">
          Reports are written from the dataset profile and the analyses you select — never from invented numbers. Edit,
          version, share and export as PDF, DOCX or Markdown.
        </p>
      </div>
      <ReportsWorkspace models={modelsForClient()} />
    </div>
  );
}
