import type { Metadata } from "next";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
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
import { formatDate, formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "My competitions" };

export const dynamic = "force-dynamic";

type SubmissionRow = {
  id: string;
  score: number | null;
  status: string;
  created_at: string;
  competitions: { title: string; slug: string } | null;
};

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

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            My competitions
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Your submissions, scores and team participations in one place.
          </p>
        </div>
        <Button asChild>
          <Link href="/competitions">Find competitions</Link>
        </Button>
      </div>

      <div className="mt-6">
        <h2 className="text-base font-semibold text-slate-900">Submissions</h2>
        <div className="mt-3">
          {submissions.length === 0 ? (
            <EmptyState
              icon={Trophy}
              title="No submissions yet"
              description="Register for a competition and submit your first solution — scored submissions appear here with their metrics."
              action={
                <Button asChild>
                  <Link href="/competitions">Browse competitions</Link>
                </Button>
              }
            />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white shadow-card">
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
                        <Badge
                          variant={
                            submission.status === "scored"
                              ? "default"
                              : submission.status === "failed"
                                ? "destructive"
                                : "muted"
                          }
                        >
                          {submission.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-semibold text-slate-900">
                        {submission.score !== null
                          ? Number(submission.score).toLocaleString("en-NG", {
                              maximumFractionDigits: 6,
                            })
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right text-slate-500">
                        {formatDateTime(submission.created_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      {teamCompetitions.length > 0 ? (
        <div className="mt-8">
          <h2 className="text-base font-semibold text-slate-900">Team participations</h2>
          <ul className="mt-3 space-y-2">
            {teamCompetitions.map((comp, index) => (
              <li key={`${comp.slug}-${index}`}>
                <Link
                  href={`/competitions/${comp.slug}`}
                  className="block rounded-md border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900 hover:border-emerald-300"
                >
                  {comp.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
