import type { Metadata } from "next";
import { ResearchWorkspace } from "@/components/ai-lab/research-workspace";
import { modelsForClient } from "@/lib/ai/openrouter";
import { requireSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Research assistant" };
export const dynamic = "force-dynamic";

export default async function ResearchPage() {
  await requireSession();
  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Research assistant</h2>
        <p className="text-sm text-slate-600">
          Organise projects and notes, and work through questions, methodology, sampling and reporting with a model that will
          not invent citations.
        </p>
      </div>
      <ResearchWorkspace models={modelsForClient()} />
    </div>
  );
}
