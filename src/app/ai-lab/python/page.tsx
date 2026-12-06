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
      <Suspense fallback={<p className="text-sm text-slate-500">Loading the Python workbench…</p>}>
        <CodeWorkbench
          language="python"
          models={modelsForClient()}
          sandbox={sandboxConfigured()}
          suggestions={[
            "Write Python to load dataset.csv and show a data quality summary.",
            "Explain this code line by line.",
            "Debug this error.",
            "Write a pandas pipeline to clean missing values and encode categories.",
            "Write a scikit-learn style train/test split and linear regression.",
          ]}
          placeholder="Ask for Python, paste code to explain, or describe an error to debug…"
          starter={STARTER}
          emptyState={
            <p className="text-xs leading-5 text-slate-500">
              Runs on your dataset only, with pandas, numpy and matplotlib. No network access.
            </p>
          }
        />
      </Suspense>
    </div>
  );
}
