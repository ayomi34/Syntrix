import type { Metadata } from "next";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { ConfigNotice } from "@/components/shared/config-notice";
import { getSessionContext } from "@/lib/auth";
import { isAiConfigured } from "@/lib/ai/openrouter";
import { AI_DAILY_REQUEST_LIMIT } from "@/lib/constants";
import { AiChat } from "./ai-chat";

export const metadata: Metadata = {
  title: "AI assistant",
  description:
    "SYNTRIX AI assistant: practical help with data science, statistics, Python, SQL and research methodology.",
};

export const dynamic = "force-dynamic";

export default async function AiPage() {
  const session = await getSessionContext();
  const configured = isAiConfigured();

  return (
    <>
      <PageHeader
        title="SYNTRIX AI assistant"
        description={`Practical help with data analysis, Python, SQL, statistics, machine learning and research methodology. Daily quota: ${AI_DAILY_REQUEST_LIMIT} conversations per member. The assistant never fabricates statistics or results.`}
      />
      <Container className="py-8">
        <div className="mx-auto mb-6 max-w-3xl rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-semibold">Looking for computed answers?</p>
          <p className="mt-1 leading-6">
            The AI Lab runs real statistics, Python and SQL against your data,
            builds charts from the results and exports reports.{" "}
            <a href="/ai-lab" className="font-medium underline">
              Open the AI Lab →
            </a>
          </p>
        </div>
        <div className="mx-auto max-w-3xl">
          {!configured ? (
            <ConfigNotice service="OpenRouter (AI assistant)">
              <p>
                The AI assistant requires an OpenRouter API key. Set{" "}
                <code className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-800">OPENROUTER_API_KEY</code> in the
                server environment (optionally{" "}
                <code className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-800">OPENROUTER_MODEL</code>) and
                restart. All other SYNTRIX features work without AI.
              </p>
            </ConfigNotice>
          ) : !session ? (
            <ConfigNotice service="Authentication">
              <p>
                <a href="/login" className="font-medium underline">
                  Sign in
                </a>{" "}
                to use the AI assistant. Conversations are tied to your account so
                fair-use quotas can be enforced.
              </p>
            </ConfigNotice>
          ) : (
            <AiChat />
          )}

          <div className="mt-8 rounded-xl border border-slate-200 bg-white shadow-card p-5">
            <h2 className="text-sm font-semibold text-slate-900">How the assistant works</h2>
            <ul className="mt-2 space-y-1.5 text-xs leading-5 text-slate-600">
              <li>
                Requests are proxied through the SYNTRIX server with per-user daily
                limits — your API keys are never exposed to the browser.
              </li>
              <li>
                The model provider is abstracted: the platform can switch models via
                configuration without changing the interface.
              </li>
              <li>
                The assistant is instructed to avoid fabricating statistics,
                datasets or partnerships. Always verify important numbers against
                the original source in the dataset repository.
              </li>
            </ul>
          </div>
        </div>
      </Container>
    </>
  );
}
