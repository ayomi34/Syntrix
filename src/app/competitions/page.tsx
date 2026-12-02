import type { Metadata } from "next";
import Link from "next/link";
import { Trophy, Plus } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfigNotice } from "@/components/shared/config-notice";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { CompetitionCard } from "@/components/competitions/competition-card";
import type { Competition } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Competitions",
  description:
    "Data science competitions on real Nigerian problems: food prices, inflation, flood risk, school performance and more, with automated evaluation and live leaderboards.",
};

export const dynamic = "force-dynamic";

const STATUS_FILTERS = [
  { key: "", label: "All" },
  { key: "open", label: "Open" },
  { key: "upcoming", label: "Upcoming" },
  { key: "closed", label: "Closed" },
  { key: "completed", label: "Completed" },
];

export default async function CompetitionsPage({
  searchParams,
}: {
  searchParams: { status?: string };
}) {
  const supabase = createClient();
  const session = await getSessionContext();
  const status = searchParams.status ?? "";

  let competitions: Competition[] = [];
  if (supabase) {
    let query = supabase
      .from("competitions")
      .select("*")
      .neq("status", "draft")
      .order("created_at", { ascending: false });
    if (status) query = query.eq("status", status);
    const { data } = await query;
    competitions = (data ?? []) as Competition[];
  }

  const canPublish =
    session &&
    ["competition_organiser", "admin", "super_admin"].includes(session.profile.role);

  return (
    <>
      <PageHeader
        title="Data science competitions"
        description="Compete on real Nigerian problems with transparent metrics, secure submissions and automated scoring. Participate individually or as a team."
        actions={
          <Button asChild>
            <Link href={canPublish ? "/competitions/new" : "/competitions/new"}>
              <Plus className="h-4 w-4" />
              Host a competition
            </Link>
          </Button>
        }
      />

      <Container className="py-8">
        {!supabase ? (
          <ConfigNotice service="Supabase database" />
        ) : (
          <>
            <nav className="mb-6 flex flex-wrap gap-2" aria-label="Filter by status">
              {STATUS_FILTERS.map((filter) => (
                <Link
                  key={filter.key}
                  href={filter.key ? `/competitions?status=${filter.key}` : "/competitions"}
                  className={cn(
                    "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                    status === filter.key
                      ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  )}
                >
                  {filter.label}
                </Link>
              ))}
            </nav>

            {competitions.length === 0 ? (
              <EmptyState
                icon={Trophy}
                title="No competitions in this view"
                description="Competitions are published by verified organisations and competition organisers. Check the other tabs, or host a competition for your organisation."
                action={
                  <Button asChild>
                    <Link href="/competitions/new">Host a competition</Link>
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {competitions.map((competition) => (
                  <CompetitionCard key={competition.id} competition={competition} />
                ))}
              </div>
            )}

            <div className="mt-10 rounded-lg border border-slate-200 bg-white p-6">
              <div className="flex items-start gap-3">
                <Badge variant="info">For organisations</Badge>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Bring your challenge to Nigeria&apos;s data community
                  </h2>
                  <p className="mt-1.5 text-sm leading-6 text-slate-600">
                    Universities, agencies, startups and businesses can publish
                    competitions, sponsor challenges and recruit from the leaderboard.
                    Organisations must complete verification first — SYNTRIX does not
                    assume any affiliation before that.
                  </p>
                  <div className="mt-4 flex gap-2">
                    <Button asChild size="sm">
                      <Link href="/organisations/new">Verify your organisation</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/competitions/new">Publish a competition</Link>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </Container>
    </>
  );
}
