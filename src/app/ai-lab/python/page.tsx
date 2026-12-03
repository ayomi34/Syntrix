import type { Metadata } from "next";
import { Suspense } from "react";
import { CodeWorkbench } from "@/components/ai-lab/code-workbench";
import { modelsForClient } from "@/lib/ai/openrouter";
import { sandboxConfigured } from "@/lib/ai/sandbox";
import { requireSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Python assistant" };
export const dynamic = "force-dynamic";

const STARTER = `import pandas as pd

frame = pd.read_csv("dataset.csv")
print(frame.shape)
print(frame.head())
print(frame.describe(include="all").T)
`;

export default async function PythonPage() {
  await requireSession();
  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Python assistant</h2>
        <p className="text-sm text-slate-600">
          Generate, explain and debug data-science Python. Code runs in the isolated sandbox with your dataset attached as{" "}
          <code className="rounded bg-slate-100 px-1 text-xs">dataset.csv</code>.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading the Python workbench…</p>}>
        <CodeWorkbench
          language="python"
          models={modelsForClient()}
          sandbox={sandboxConfigured()}
          suggestions={[
            "Write Python to load dataset.csv and show a data-quality summary.",
            "Explain this code line by line.",
            "Debug this error.",
            "Write a pandas pipeline to clean missing values and encode categories.",
            "Write a scikit-learn style train/test split and linear regression.",
          ]}
          placeholder="Ask for Python, paste code to explain, or describe an error to debug…"
          starter={STARTER}
          emptyState={
            <div className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              <p className="font-medium text-slate-800">The sandbox only sees your dataset — never the SYNTRIX database.</p>
              <p className="mt-1">
                pandas, numpy and matplotlib are available; there is no network access and runs are time limited. Ask for code,
                then run it here.
              </p>
            </div>
          }
        />
      </Suspense>
    </div>
  );
}
