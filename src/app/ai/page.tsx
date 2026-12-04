import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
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
        description={`Practical help with data analysis, Python, SQL, statistics and research. Daily quota: ${AI_DAILY_REQUEST_LIMIT} conversations per member.`}
        actions={
          <Button asChild variant="outline">
            <Link href="/ai-lab">Open AI Lab</Link>
          </Button>
        }
      />
      <Container className="py-8">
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
                fair use quotas can be enforced.
              </p>
            </ConfigNotice>
          ) : (
            <AiChat />
          )}

          <details className="mt-8 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs leading-6 text-slate-600">
            <summary className="cursor-pointer font-medium text-slate-700">
              How the assistant works
            </summary>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>
                Requests pass through the SYNTRIX server with per member daily limits.
                API keys are never exposed to the browser.
              </li>
              <li>
                Answers are grounded in the platform. Verify important numbers against
                the original source.
              </li>
            </ul>
          </details>
        </div>
      </Container>
    </>
  );
}
