import type { Metadata } from "next";
import { Suspense } from "react";
import { AnalystWorkspace } from "@/components/ai-lab/analyst-workspace";
import { modelsForClient } from "@/lib/ai/openrouter";
import { requireSession } from "@/lib/auth";

export const metadata: Metadata = { title: "AI Data Analyst" };
export const dynamic = "force-dynamic";

export default async function AnalystPage() {
  await requireSession();
  return (
    <div className="space-y-3">
      <Suspense fallback={<p className="text-sm text-slate-500">Loading the analyst workspace…</p>}>
        <AnalystWorkspace models={modelsForClient()} />
      </Suspense>
    </div>
  );
}
