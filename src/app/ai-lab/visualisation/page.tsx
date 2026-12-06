import type { Metadata } from "next";
import { Suspense } from "react";
import { ChartStudio } from "@/components/ai-lab/chart-studio";
import { modelsForClient } from "@/lib/ai/openrouter";
import { requireSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Visualisation studio" };
export const dynamic = "force-dynamic";

export default async function VisualisationPage() {
  await requireSession();
  return (
    <div className="space-y-3">
      <Suspense fallback={<p className="text-sm text-slate-500">Loading the studio…</p>}>
        <ChartStudio models={modelsForClient()} />
      </Suspense>
    </div>
  );
}
