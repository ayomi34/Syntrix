import type { Metadata } from "next";
import Link from "next/link";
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
import { metricLabel } from "@/lib/constants";
import { formatDate, formatDateTime, formatNaira } from "@/lib/format";
import type { Competition } from "@/lib/types";

export const metadata: Metadata = { title: "Admin · Competitions" };

export const dynamic = "force-dynamic";

export default async function AdminCompetitionsPage() {
  const supabase = createClient()!;
  const { data } = await supabase
    .from("competitions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);
  const competitions = (data ?? []) as Competition[];

  return (
    <div>
      <h2 className="text-lg font-semibold text-slate-900">Competitions</h2>
      <p className="mt-1 text-sm text-slate-600">
        All competitions across the platform, including drafts. Organisers manage
        their own competitions and ground truth files; administrators can intervene
        where needed.
      </p>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Competition</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Metric</TableHead>
              <TableHead className="text-right">Participants</TableHead>
              <TableHead className="text-right">Submissions</TableHead>
              <TableHead className="text-right">Prize</TableHead>
              <TableHead className="text-right">Deadline</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {competitions.map((competition) => (
              <TableRow key={competition.id}>
                <TableCell>
                  <Link
                    href={`/competitions/${competition.slug}`}
                    className="font-medium text-slate-900 hover:text-emerald-700"
                  >
                    {competition.title}
                  </Link>
                  <div className="text-xs text-slate-400">
                    Created {formatDate(competition.created_at)}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge
                    variant={
                      competition.status === "open"
                        ? "solid"
                        : competition.status === "draft"
                          ? "muted"
                          : "warning"
                    }
                  >
                    {competition.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs text-slate-600">
                  {metricLabel(competition.evaluation_metric)}
                </TableCell>
                <TableCell className="text-right text-sm text-slate-600">
                  {competition.participant_count}
                </TableCell>
                <TableCell className="text-right text-sm text-slate-600">
                  {competition.submission_count}
                </TableCell>
                <TableCell className="text-right text-sm text-slate-600">
                  {competition.prize_amount_ngn
                    ? formatNaira(competition.prize_amount_ngn)
                    : "None"}
                </TableCell>
                <TableCell className="text-right text-sm text-slate-500">
                  {formatDateTime(competition.deadline)}
                </TableCell>
              </TableRow>
            ))}
            {competitions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-sm text-slate-500">
                  No competitions yet. Publish the first challenge from the
                  competitions page.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
