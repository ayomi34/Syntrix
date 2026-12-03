import Link from "next/link";
import { CalendarClock, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Competition } from "@/lib/types";
import { metricLabel } from "@/lib/constants";
import { daysUntil, formatDate, formatNaira, hasPassed } from "@/lib/format";
import { truncate } from "@/lib/utils";

const STATUS_VARIANT: Record<string, "solid" | "warning" | "muted" | "info"> = {
  open: "solid",
  upcoming: "info",
  closed: "warning",
  judging: "warning",
  completed: "muted",
  draft: "muted",
};

export function CompetitionCard({ competition }: { competition: Competition }) {
  const deadlinePassed = hasPassed(competition.deadline);
  return (
    <article className="group flex flex-col rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover">
      <div className="flex items-center justify-between gap-2">
        <Badge variant={STATUS_VARIANT[competition.status] ?? "muted"}>
          {competition.status.charAt(0).toUpperCase() + competition.status.slice(1)}
        </Badge>
        <span className="text-xs font-medium text-slate-500">
          {metricLabel(competition.evaluation_metric)}
        </span>
      </div>

      <h3 className="mt-3 text-[15px] font-semibold leading-snug text-slate-900">
        <Link
          href={`/competitions/${competition.slug}`}
          className="transition-colors group-hover:text-emerald-700"
        >
          {competition.title}
        </Link>
      </h3>

      <p className="mt-2 line-clamp-3 flex-1 text-sm leading-6 text-slate-600">
        {truncate(competition.problem_statement, 150)}
      </p>

      <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <div className="flex items-center gap-1.5">
          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span>
            Deadline {formatDate(competition.deadline)}
            {!deadlinePassed && competition.status === "open"
              ? ` · ${daysUntil(competition.deadline)} days left`
              : ""}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-slate-400" />
            {competition.participant_count} participant
            {competition.participant_count === 1 ? "" : "s"}
          </span>
          {competition.prize_amount_ngn ? (
            <span className="font-semibold text-emerald-700">
              {formatNaira(competition.prize_amount_ngn)}
            </span>
          ) : competition.prize_description ? (
            <span>Prizes available</span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
