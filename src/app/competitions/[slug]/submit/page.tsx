import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import { metricLabel } from "@/lib/constants";
import { hasPassed } from "@/lib/format";
import { SubmissionForm } from "@/components/competitions/submission-form";

export const metadata: Metadata = { title: "Submit solution" };

export const dynamic = "force-dynamic";

export default async function CompetitionSubmitPage({
  params,
}: {
  params: { slug: string };
}) {
  const session = await requireSession();
  const supabase = createClient();
  if (!supabase) {
    return (
      <Container className="py-12">
        <p>Supabase is not configured.</p>
      </Container>
    );
  }

  const { data: competition } = await supabase
    .from("competitions")
    .select("id, title, slug, status, deadline, submission_format, evaluation_metric")
    .eq("slug", params.slug)
    .single();
  if (!competition) notFound();

  const { data: participantRows } = await supabase
    .from("competition_participants")
    .select("id")
    .eq("competition_id", competition.id)
    .or(`profile_id.eq.${session.profile.id}`)
    .limit(1);
  const { data: teamRows } = await supabase
    .from("team_members")
    .select("team_id, teams(competition_id)")
    .eq("profile_id", session.profile.id);
  const registeredViaTeam = (teamRows ?? []).some(
    (r) => (r.teams as unknown as { competition_id: string } | null)?.competition_id === competition.id
  );
  const registered = (participantRows?.length ?? 0) > 0 || registeredViaTeam;

  const deadlinePassed = hasPassed(competition.deadline);
  const accepting = competition.status === "open" && !deadlinePassed;

  return (
    <>
      <PageHeader
        title={`Submit to ${competition.title}`}
        description={`Evaluation metric: ${metricLabel(competition.evaluation_metric)}. ${competition.submission_format}`}
        breadcrumb={
          <Link href={`/competitions/${competition.slug}`} className="hover:text-emerald-700">
            Back to competition
          </Link>
        }
      />
      <Container className="py-10">
        <div className="max-w-2xl">
          {!registered ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6">
              <h2 className="text-base font-semibold text-slate-900">
                You are not registered for this competition
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Register first — it takes one click — then return here to submit your
                solution.
              </p>
              <Button asChild className="mt-4">
                <Link href={`/competitions/${competition.slug}`}>Go to registration</Link>
              </Button>
            </div>
          ) : !accepting ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
              <h2 className="text-base font-semibold text-slate-900">
                {deadlinePassed ? "The submission deadline has passed" : "Submissions are not open yet"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Your existing submissions remain on the leaderboard. Organisers may
                reopen submissions under the published rules.
              </p>
              <Button asChild variant="outline" className="mt-4">
                <Link href={`/competitions/${competition.slug}/leaderboard`}>
                  View leaderboard
                </Link>
              </Button>
            </div>
          ) : (
            <SubmissionForm
              competitionId={competition.id}
              competitionSlug={competition.slug}
              submissionFormat={competition.submission_format}
            />
          )}
        </div>
      </Container>
    </>
  );
}
