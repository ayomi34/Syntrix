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
      <div>
        <h2 className="text-lg font-semibold text-slate-900">AI Data Analyst</h2>
        <p className="text-sm text-slate-600">
          Ask a question in plain English. The model picks the method and columns, the engine computes on the real rows, and
          the model explains the output.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading the analyst workspace…</p>}>
        <AnalystWorkspace models={modelsForClient()} />
      </Suspense>
    </div>
  );
}
