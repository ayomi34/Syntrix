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
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Visualisation studio</h2>
        <p className="text-sm text-slate-600">
          Describe a chart; the model chooses the encoding and the engine draws it from real values. Export as PNG or SVG.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading the studio…</p>}>
        <ChartStudio models={modelsForClient()} />
      </Suspense>
    </div>
  );
}
