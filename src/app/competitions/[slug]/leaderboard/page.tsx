import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Medal } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createClient } from "@/lib/supabase/server";
import { metricDirection, metricLabel } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Leaderboard" };

export const dynamic = "force-dynamic";

type LeaderboardRow = {
  rank: number;
  profile_id: string | null;
  team_id: string | null;
  display_name: string;
  best_score: number;
  submission_count: number;
  last_submission_at: string;
};

export default async function CompetitionLeaderboardPage({
  params,
}: {
  params: { slug: string };
}) {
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
    .select("id, title, slug, evaluation_metric, status")
    .eq("slug", params.slug)
    .single();
  if (!competition) notFound();

  const { data: leaderboard } = await supabase.rpc("competition_leaderboard", {
    comp_id: competition.id,
  });
  const rows = (leaderboard ?? []) as LeaderboardRow[];
  const direction = metricDirection(competition.evaluation_metric);

  return (
    <>
      <PageHeader
        title={`${competition.title} — leaderboard`}
        description={`${metricLabel(competition.evaluation_metric)} · ${
          direction === "minimize" ? "lower is better" : "higher is better"
        }. Best scored submission per participant.`}
        breadcrumb={
          <Link href={`/competitions/${competition.slug}`} className="hover:text-emerald-700">
            Back to competition
          </Link>
        }
      />
      <Container className="py-10">
        {rows.length === 0 ? (
          <EmptyState
            icon={Medal}
            title="No scored submissions yet"
            description="The leaderboard populates as submissions are validated and scored by the evaluation engine. Check back after the first scoring runs."
            action={
              <Link href={`/competitions/${competition.slug}`} className="text-sm font-medium text-emerald-700 hover:underline">
                Go to the competition
              </Link>
            }
          />
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white shadow-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Rank</TableHead>
                  <TableHead>Participant</TableHead>
                  <TableHead className="text-right">Best score</TableHead>
                  <TableHead className="text-right">Submissions</TableHead>
                  <TableHead className="text-right">Last submission</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={`${row.profile_id ?? row.team_id}-${row.rank}`}>
                    <TableCell>
                      {row.rank <= 3 ? (
                        <Badge variant={row.rank === 1 ? "solid" : "default"}>
                          <Medal className="h-3 w-3" />
                          {row.rank}
                        </Badge>
                      ) : (
                        <span className="text-sm text-slate-500">{row.rank}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {row.team_id ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                          {row.display_name}
                          <Badge variant="muted">Team</Badge>
                        </span>
                      ) : row.profile_id ? (
                        <Link
                          href={`/people/${row.display_name}`}
                          className="font-medium text-slate-900 hover:text-emerald-700"
                        >
                          {row.display_name}
                        </Link>
                      ) : (
                        <span className="font-medium text-slate-900">{row.display_name}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-slate-900">
                      {Number(row.best_score).toLocaleString("en-NG", {
                        maximumFractionDigits: 6,
                      })}
                    </TableCell>
                    <TableCell className="text-right text-slate-600">
                      {row.submission_count}
                    </TableCell>
                    <TableCell className="text-right text-slate-500">
                      {formatDateTime(row.last_submission_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Container>
    </>
  );
}
