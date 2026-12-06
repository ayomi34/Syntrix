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
      <ResearchWorkspace models={modelsForClient()} />
    </div>
  );
}
