import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Container } from "@/components/layout/container";
import { LabTabs } from "@/components/ai-lab/lab-tabs";
import { getSessionContext } from "@/lib/auth";

export const metadata: Metadata = {
  title: { default: "AI Lab", template: "%s · SYNTRIX AI Lab" },
  description:
    "SYNTRIX AI Lab: analyse datasets with real computation, generate Python and SQL, build charts, run statistics, write research and produce analytical reports.",
};

export const dynamic = "force-dynamic";

export default async function AiLabLayout({ children }: { children: React.ReactNode }) {
  const session = await getSessionContext();
  if (!session) {
    redirect("/login?next=/ai-lab");
  }

  return (
    <Container className="py-6 sm:py-8">
      <header className="mb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700">SYNTRIX AI Lab</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            An analytical workspace, not a chatbot
          </h1>
          <p className="text-xs text-slate-500">
            Signed in as <span className="font-medium text-slate-700">@{session.profile.username}</span>
          </p>
        </div>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Every number is computed from your data by the SYNTRIX engine; the language model plans, explains and writes — it
          never invents results.
        </p>
      </header>
      <LabTabs />
      <details className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs leading-6 text-slate-600 shadow-card">
        <summary className="cursor-pointer font-medium text-slate-700">
          What data leaves SYNTRIX? (Nigeria Data Protection Act 2023)
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>
            Uploaded files stay in your private Supabase bucket. Row-level security ties every dataset,
            analysis, chart and report to your account.
          </li>
          <li>
            Python and SQL run in an isolated sandbox with no network access; it receives your code and at
            most the first 20,000 rows of the selected dataset, and returns results only.
          </li>
          <li>
            When you ask an AI assistant for help, OpenRouter (the model gateway) receives your prompt, the
            recent conversation and a <span className="font-medium">profile</span> of the attached dataset:
            column names and types, missing/unique counts, numeric ranges and up to three frequent category
            values — plus any computed result you ask it to interpret. Whole rows are not sent.
          </li>
          <li>
            Only process personal data you are authorised to handle. You can delete datasets, charts and
            reports at any time; deleting a dataset removes its analyses and the stored file.
          </li>
        </ul>
      </details>
      <div className="mt-5">{children}</div>
    </Container>
  );
}
