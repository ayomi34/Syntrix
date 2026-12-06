import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarClock,
  ClipboardList,
  Database,
  FileCheck2,
  Gauge,
  Gift,
  Info,
  Target,
  Users,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/misc";
import { Markdown } from "@/components/shared/markdown";
import { ConfigNotice } from "@/components/shared/config-notice";
import { ReportButton } from "@/components/shared/report-button";
import { CompetitionActions } from "@/components/competitions/competition-actions";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { metricDirection, metricLabel, PARTICIPATION_TYPES } from "@/lib/constants";
import { daysUntil, formatDate, formatDateTime, formatNaira, hasPassed } from "@/lib/format";
import type { Competition, Dataset, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const supabase = createClient();
  if (!supabase) return { title: "Competition" };
  const { data } = await supabase
    .from("competitions")
    .select("title, problem_statement")
    .eq("slug", params.slug)
    .single();
  return data
    ? { title: data.title, description: data.problem_statement.slice(0, 160) }
    : { title: "Competition" };
}

export default async function CompetitionDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  const supabase = createClient();
  const session = await getSessionContext();

  if (!supabase) {
    return (
      <Container className="py-8">
        <ConfigNotice service="Supabase database" />
      </Container>
    );
  }

  const { data } = await supabase
    .from("competitions")
    .select(
      "*, datasets(id, title, slug, description, licence, source_name), profiles!competitions_organiser_id_fkey(username, full_name, professional_title)"
    )
    .eq("slug", params.slug)
    .single();

  const competition = data as
    | (Competition & {
        datasets: Pick<Dataset, "id" | "title" | "slug" | "description" | "licence" | "source_name"> | null;
        profiles: Pick<Profile, "username" | "full_name" | "professional_title"> | null;
      })
    | null;

  if (!competition) notFound();

  const canView =
    competition.status !== "draft" ||
    (session && competition.organiser_id === session.profile.id) ||
    ["admin", "super_admin"].includes(session?.profile.role ?? "");
  if (!canView) notFound();

  // Participation state for the signed-in user.
  let registered = false;
  let team: { id: string; name: string } | null = null;
  let mySubmissions = 0;
  if (session) {
    const { data: participant } = await supabase
      .from("competition_participants")
      .select("id, team_id")
      .eq("competition_id", competition.id)
      .or(`profile_id.eq.${session.profile.id},team_id.not.is.null`)
      .limit(50);
    const rows = participant ?? [];
    const ownRow = rows.find((r) => r.team_id === null) ? rows.find((r) => r.team_id === null) : null;
    if (ownRow) registered = true;
    // Team membership check.
    const { data: teamRows } = await supabase
      .from("team_members")
      .select("team_id, teams(id, name, competition_id)")
      .eq("profile_id", session.profile.id);
    const compTeam = (teamRows ?? [])
      .map((r) => r.teams as unknown as { id: string; name: string; competition_id: string } | null)
      .find((t) => t && t.competition_id === competition.id);
    if (compTeam) {
      team = { id: compTeam.id, name: compTeam.name };
      registered = true;
    }
    const { count } = await supabase
      .from("submissions")
      .select("id", { count: "exact", head: true })
      .eq("competition_id", competition.id)
      .eq("profile_id", session.profile.id);
    mySubmissions = count ?? 0;
  }

  const isOrganiser =
    session &&
    (competition.organiser_id === session.profile.id ||
      ["admin", "super_admin"].includes(session.profile.role));
  const deadlinePassed = hasPassed(competition.deadline);

  return (
    <>
      <div className="page-header">
        <Container className="py-8">
          <nav className="mb-4 text-sm text-slate-500" aria-label="Breadcrumb">
            <Link href="/competitions" className="hover:text-emerald-700">
              Competitions
            </Link>{" "}
            / {competition.title}
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={competition.status === "open" ? "solid" : "muted"}>
              {competition.status.charAt(0).toUpperCase() + competition.status.slice(1)}
            </Badge>
            <Badge variant="muted">{metricLabel(competition.evaluation_metric)}</Badge>
            <Badge variant="outline">
              {PARTICIPATION_TYPES.find((p) => p.key === competition.participation_type)?.label ??
                competition.participation_type}
            </Badge>
          </div>
          <h1 className="mt-3 max-w-3xl text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            {competition.title}
          </h1>
          {competition.theme ? (
            <p className="mt-2 text-sm font-medium text-emerald-700">{competition.theme}</p>
          ) : null}

          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-slate-100 pt-6 sm:grid-cols-4">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Deadline
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {formatDateTime(competition.deadline)}
                {competition.status === "open" && !deadlinePassed ? (
                  <span className="block text-xs font-normal text-slate-500">
                    {daysUntil(competition.deadline)} days remaining
                  </span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Prize
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {competition.prize_amount_ngn
                  ? formatNaira(competition.prize_amount_ngn)
                  : competition.prize_description
                    ? "See prize details"
                    : "Not specified"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Participants
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {competition.participant_count}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Submissions
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {competition.submission_count}
              </dd>
            </div>
          </dl>
        </Container>
      </div>

      <Container className="grid grid-cols-1 gap-10 py-8 lg:grid-cols-[1.7fr_1fr]">
        <div className="space-y-8">
          <section>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <Target className="h-5 w-5 text-emerald-600" />
              Problem statement
            </h2>
            <Markdown content={competition.problem_statement} className="md-body mt-3" />
          </section>

          {competition.background ? (
            <section>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                <Info className="h-5 w-5 text-emerald-600" />
                Background
              </h2>
              <Markdown content={competition.background} className="md-body mt-3" />
            </section>
          ) : null}

          {competition.objectives ? (
            <section>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                <Gauge className="h-5 w-5 text-emerald-600" />
                Objectives
              </h2>
              <Markdown content={competition.objectives} className="md-body mt-3" />
            </section>
          ) : null}

          <section>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <Database className="h-5 w-5 text-emerald-600" />
              Data
            </h2>
            {competition.datasets ? (
              <div className="mt-3 rounded-xl border border-slate-200 bg-white shadow-card p-5">
                <div className="text-xs uppercase tracking-wide text-slate-400">
                  Official competition dataset
                </div>
                <h3 className="mt-1 text-base font-semibold text-slate-900">
                  <Link
                    href={`/datasets/${competition.datasets.slug}`}
                    className="hover:text-emerald-700"
                  >
                    {competition.datasets.title}
                  </Link>
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {competition.datasets.description}
                </p>
                <div className="mt-3 text-xs text-slate-500">
                  Source: {competition.datasets.source_name} · Licence:{" "}
                  {competition.datasets.licence}
                </div>
                <Link
                  href={`/ai-lab/datasets?import=${competition.datasets.id}`}
                  className="mt-4 inline-flex text-sm font-medium text-emerald-700 hover:text-emerald-800"
                >
                  Import into the AI Lab to explore it →
                </Link>
              </div>
            ) : (
              <p className="mt-3 text-sm leading-6 text-slate-600">
                The organiser has not attached a public dataset. Registered
                participants receive data access instructions from the organiser.
              </p>
            )}
          </section>

          <section>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <FileCheck2 className="h-5 w-5 text-emerald-600" />
              Evaluation
            </h2>
            <div className="mt-3 rounded-xl border border-slate-200 bg-white shadow-card p-5">
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Metric
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-slate-900">
                    {metricLabel(competition.evaluation_metric)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Objective
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-slate-900">
                    {metricDirection(competition.evaluation_metric) === "minimize"
                      ? "Minimise the score"
                      : "Maximise the score"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Submission format
                  </dt>
                  <dd className="mt-1 text-sm text-slate-900">
                    {competition.submission_format}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-xs leading-5 text-slate-500">
                Scores are computed server side against a hidden reference file.
                Submissions are validated for structure, row coverage and numeric
                values before scoring. The leaderboard reflects the best scored
                submission per participant.
              </p>
            </div>
          </section>

          {competition.rules ? (
            <section>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                <ClipboardList className="h-5 w-5 text-emerald-600" />
                Rules
              </h2>
              <Markdown content={competition.rules} className="md-body mt-3" />
            </section>
          ) : null}

          {competition.prize_description || competition.prize_amount_ngn ? (
            <section>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                <Gift className="h-5 w-5 text-emerald-600" />
                Prizes
              </h2>
              <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-5">
                {competition.prize_amount_ngn ? (
                  <div className="text-xl font-semibold text-emerald-900">
                    {formatNaira(competition.prize_amount_ngn)}
                  </div>
                ) : null}
                {competition.prize_description ? (
                  <Markdown content={competition.prize_description} className="md-body mt-2" />
                ) : null}
                <p className="mt-3 text-xs text-emerald-800">
                  Prize terms are set by the organiser. Verify payment details with
                  the organiser through official channels before sharing financial
                  information.
                </p>
              </div>
            </section>
          ) : null}
        </div>

        <aside className="space-y-6">
          <CompetitionActions
            competition={{
              id: competition.id,
              slug: competition.slug,
              title: competition.title,
              status: competition.status,
              deadline: competition.deadline,
              participationType: competition.participation_type,
              maxTeamSize: competition.max_team_size,
              hasGroundTruth: Boolean(competition.ground_truth_path),
            }}
            signedIn={Boolean(session)}
            registered={registered}
            team={team}
            mySubmissions={mySubmissions}
            isOrganiser={Boolean(isOrganiser)}
          />

          <div className="rounded-xl border border-slate-200 bg-white shadow-card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Organised by</h2>
            <div className="mt-3">
              <div className="text-sm font-medium text-slate-900">
                {competition.profiles?.full_name || competition.profiles?.username || "SYNTRIX"}
              </div>
              {competition.profiles?.professional_title ? (
                <div className="text-xs text-slate-500">
                  {competition.profiles.professional_title}
                </div>
              ) : null}
              {competition.profiles?.username ? (
                <Link
                  href={`/people/${competition.profiles.username}`}
                  className="mt-2 inline-block text-xs font-medium text-emerald-700 hover:underline"
                >
                  View organiser profile
                </Link>
              ) : null}
            </div>
            <Separator className="my-4" />
            <div className="flex items-start gap-2 text-xs text-slate-500">
              <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p>
                Competition organisers are responsible for their problem statements,
                datasets and prizes. SYNTRIX verifies organisations but does not
                endorse any claim not shown on the verified profile.
              </p>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/competitions/${competition.slug}/leaderboard`}>
                  View leaderboard
                </Link>
              </Button>
              <ReportButton entityType="competition" entityId={competition.id} />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CalendarClock className="h-4 w-4 text-emerald-600" />
              Key dates
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Opens</dt>
                <dd className="text-slate-900">{formatDate(competition.starts_at) ?? "Immediately"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Submissions close</dt>
                <dd className="text-slate-900">{formatDateTime(competition.deadline)}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </Container>
    </>
  );
}
