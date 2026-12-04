import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { getSessionContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AI_DAILY_REQUEST_LIMIT } from "@/lib/constants";
import { AiChat } from "./ai-chat";

export const metadata: Metadata = {
  title: "SYNTRIX AI Assistant",
  description:
    "SYNTRIX AI assistant: practical guidance on data cleaning, Python, SQL, statistics, machine learning and Nigerian research methodology.",
};

export const dynamic = "force-dynamic";

export default async function AiPage() {
  const session = await getSessionContext();
  const supabase = createClient();

  let usedToday = 0;
  if (supabase && session) {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const { count } = await supabase
      .from("ai_usage")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", session.user.id)
      .gte("created_at", startOfDay.toISOString());
    usedToday = count ?? 0;
  }

  return (
    <div className="bg-slate-50/70">
      {/* Dark-green dotted studio banner */}
      <section className="border-b border-emerald-900 bg-emerald-950 bg-green-dots text-white">
        <Container className="py-6 sm:py-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-200">
                <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                SYNTRIX Intelligence
              </div>
              <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                SYNTRIX AI Assistant
              </h1>
              <p className="mt-1.5 text-sm leading-6 text-white/80">
                Practical help with data cleaning, Python, SQL, statistical testing,
                competition strategy and Nigerian research methodology.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {session ? (
                <div className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white/90">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span>
                    Daily quota:{" "}
                    <strong className="font-semibold text-white">
                      {usedToday} / {AI_DAILY_REQUEST_LIMIT}
                    </strong>
                  </span>
                </div>
              ) : (
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="border-white/25 bg-white/5 text-white hover:border-white/40 hover:bg-white/15 hover:text-white"
                >
                  <Link href="/login?next=/ai">Sign in to sync quota</Link>
                </Button>
              )}

              <Button
                asChild
                size="sm"
                className="bg-white text-emerald-950 hover:bg-emerald-50"
              >
                <Link href="/ai-lab">
                  Open AI Lab
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </Container>
      </section>

      <Container className="py-6 sm:py-8">
        <AiChat
          signedIn={Boolean(session)}
          username={session?.profile.username ?? null}
          initialUsed={usedToday}
          dailyLimit={AI_DAILY_REQUEST_LIMIT}
        />
      </Container>
    </div>
  );
}
