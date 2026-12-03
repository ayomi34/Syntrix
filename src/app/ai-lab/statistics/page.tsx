import type { Metadata } from "next";
import { Suspense } from "react";
import { StatisticsWorkbench } from "@/components/ai-lab/statistics-workbench";
import { modelsForClient } from "@/lib/ai/openrouter";
import { requireSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Statistical analysis" };
export const dynamic = "force-dynamic";

export default async function StatisticsPage() {
  await requireSession();
  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Statistical analysis</h2>
        <p className="text-sm text-slate-600">
          Tests and intervals computed directly from your data with validated distribution functions. Assumptions and
          limitations are shown with every result.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading the statistics workbench…</p>}>
        <StatisticsWorkbench models={modelsForClient()} />
      </Suspense>
    </div>
  );
}
