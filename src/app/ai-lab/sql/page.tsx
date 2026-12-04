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
      <div>
        <h2 className="text-lg font-semibold text-slate-900">SQL assistant</h2>
        <p className="text-sm text-slate-600">
          Generate, explain and optimise SQL, then run it read only against a sandboxed SQLite copy of your dataset. The
          SYNTRIX database is never exposed to these queries.
        </p>
      </div>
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
            <div className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              <p className="font-medium text-slate-800">Your dataset becomes a table called dataset.</p>
              <p className="mt-1">
                Only SELECT statements are accepted. PRAGMA, ATTACH, DDL, writes and multiple statements are rejected, and
                queries are time limited with capped result sets.
              </p>
            </div>
          }
        />
      </Suspense>
    </div>
  );
}
