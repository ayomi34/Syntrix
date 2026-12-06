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
      <ReportsWorkspace models={modelsForClient()} />
    </div>
  );
}
