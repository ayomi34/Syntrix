import type { Metadata } from "next";
import Link from "next/link";
import { Target, Trophy, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { AccountHeader } from "@/components/dashboard/account-header";
import { AccountPanel } from "@/components/dashboard/account-panel";
import { AccountStat } from "@/components/dashboard/account-stat";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "My competitions" };

export const dynamic = "force-dynamic";

type SubmissionRow = {
  id: string;
  score: number | null;
  status: string;
  created_at: string;
  competitions: { title: string; slug: string } | null;
};

const STATUS_LABEL: Record<string, string> = {
  queued: "Queued",
  scored: "Scored",
  failed: "Failed",
  pending_review: "Under review",
};

function statusVariant(status: string) {
  if (status === "scored") return "default" as const;
  if (status === "failed") return "destructive" as const;
  return "muted" as const;
}

function formatScore(score: number | null) {
  if (score === null) return "None";
  return Number(score).toLocaleString("en-NG", { maximumFractionDigits: 6 });
}

export default async function MyCompetitionsPage() {
  const session = await requireSession();
  const supabase = createClient();
  const userId = session.profile.id;

  const [{ data: submissionData }, { data: teamData }] = await Promise.all([
    supabase!
      .from("submissions")
      .select("id, score, status, created_at, competitions(title, slug)")
      .eq("profile_id", userId)
      .order("created_at", { ascending: false }),
    supabase!
      .from("team_members")
      .select("teams(competition_id, competitions(title, slug))")
      .eq("profile_id", userId),
  ]);

  const submissions = (submissionData ?? []) as unknown as SubmissionRow[];
  const teamCompetitions = (teamData ?? [])
    .map((row) => row.teams as unknown as { competitions: { title: string; slug: string } | null } | null)
    .map((t) => t?.competitions)
    .filter(Boolean) as { title: string; slug: string }[];

  const scored = submissions.filter((s) => s.status === "scored");
  const best = scored.reduce(
    (top, sub) =>
      top === null || (sub.score ?? 0) > (top.score ?? 0) ? sub : top,
    null as SubmissionRow | null
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      <AccountHeader
        eyebrow="Your work"
        title="My competitions"
        description="Your submissions, scores and team participations. Every result is scored by the platform's own evaluation engine."
        actions={
          <Button asChild size="sm" className="w-full sm:w-auto">
            <Link href="/competitions">Find competitions</Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <AccountStat
          label="Submissions"
          value={formatNumber(submissions.length)}
          icon={Trophy}
        />
        <AccountStat
          label="Scored"
          value={formatNumber(scored.length)}
          icon={Target}
        />
        <AccountStat
          label="Best score"
          value={
            best && best.score !== null
              ? Number(best.score).toLocaleString("en-NG", {
                  maximumFractionDigits: 4,
                })
              : "None"
          }
          icon={Target}
        />
        <AccountStat
          label="Teams"
          value={formatNumber(teamCompetitions.length)}
          icon={Users}
        />
      </div>

      <AccountPanel
        title="Submissions"
        description="Every file you have submitted, with its evaluation status."
        icon={<Trophy className="h-4 w-4 text-emerald-600" />}
        bodyClassName="p-0"
      >
        {submissions.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              icon={Trophy}
              title="No submissions yet"
              description="Register for a competition and submit your first solution. Scored submissions appear here with their metrics."
              action={
                <Button asChild>
                  <Link href="/competitions">Browse competitions</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <>
            {/* Phones: a card per submission. */}
            <ul className="divide-y divide-slate-100 lg:hidden">
              {submissions.map((submission) => (
                <li key={submission.id} className="px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    {submission.competitions ? (
                      <Link
                        href={`/competitions/${submission.competitions.slug}`}
                        className="text-sm font-semibold leading-6 text-slate-900 hover:text-emerald-700"
                      >
                        {submission.competitions.title}
                      </Link>
                    ) : (
                      <p className="text-sm font-semibold leading-6 text-slate-600">
                        Competition submission
                      </p>
                    )}
                    <Badge variant={statusVariant(submission.status)}>
                      {STATUS_LABEL[submission.status] ?? submission.status}
                    </Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">
                      {formatScore(submission.score)}
                    </span>
                    <span>{formatDateTime(submission.created_at)}</span>
                  </div>
                </li>
              ))}
            </ul>

            {/* Tablet and up: the full table. */}
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Competition</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Score</TableHead>
                    <TableHead className="text-right">Submitted</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {submissions.map((submission) => (
                    <TableRow key={submission.id}>
                      <TableCell>
                        {submission.competitions ? (
                          <Link
                            href={`/competitions/${submission.competitions.slug}`}
                            className="font-medium text-slate-900 hover:text-emerald-700"
                          >
                            {submission.competitions.title}
                          </Link>
                        ) : (
                          <span className="text-slate-600">Competition</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(submission.status)}>
                          {STATUS_LABEL[submission.status] ?? submission.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-semibold text-slate-900">
                        {formatScore(submission.score)}
                      </TableCell>
                      <TableCell className="text-right text-slate-500">
                        {formatDateTime(submission.created_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </AccountPanel>

      {teamCompetitions.length > 0 ? (
        <AccountPanel
          title="Team participations"
          description="Competitions you are taking part in as part of a team."
          icon={<Users className="h-4 w-4 text-emerald-600" />}
        >
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {teamCompetitions.map((comp, index) => (
              <li key={`${comp.slug}-${index}`}>
                <Link
                  href={`/competitions/${comp.slug}`}
                  className="group flex min-w-0 items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-3 transition-colors hover:border-emerald-300 hover:bg-emerald-50 sm:px-4"
                >
                  <span className="truncate text-sm font-medium text-slate-900 group-hover:text-emerald-800">
                    {comp.title}
                  </span>
                  <Trophy className="h-4 w-4 shrink-0 text-emerald-500" />
                </Link>
              </li>
            ))}
          </ul>
        </AccountPanel>
      ) : null}
    </div>
  );
}
