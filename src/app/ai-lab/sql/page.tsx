import type { Metadata } from "next";
import { Suspense } from "react";
import { CodeWorkbench } from "@/components/ai-lab/code-workbench";
import { modelsForClient } from "@/lib/ai/openrouter";
import { sandboxConfigured } from "@/lib/ai/sandbox";
import { requireSession } from "@/lib/auth";

export const metadata: Metadata = { title: "SQL assistant" };
export const dynamic = "force-dynamic";

const STARTER = `SELECT *
FROM dataset
LIMIT 10;`;

export default async function SqlPage() {
  await requireSession();
  return (
    <div className="space-y-3">
      <Suspense fallback={<p className="text-sm text-slate-500">Loading the SQL workbench…</p>}>
        <CodeWorkbench
          language="sql"
          models={modelsForClient()}
          sandbox={sandboxConfigured()}
          suggestions={[
            "Write SQL to calculate the average of the main numeric column by category.",
            "Explain what this query returns.",
            "Optimise this query for readability.",
            "Find the top 10 rows by the largest numeric column.",
            "Find duplicate rows.",
          ]}
          placeholder="Ask for SQL, paste a query to explain, or describe what you want to calculate…"
          starter={STARTER}
          emptyState={
            <p className="text-xs leading-5 text-slate-500">
              Your dataset is the table <code className="rounded bg-slate-100 px-1">dataset</code>. SELECT statements only.
            </p>
          }
        />
      </Suspense>
    </div>
  );
}
