import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Database } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate, formatNumber } from "@/lib/format";
import type { ProfileCompetitionResult } from "@/lib/types";

/* ── Statistic strip ──────────────────────────────────────────────────── */

export interface ProfileStat {
  label: string;
  value: string;
  icon: LucideIcon;
}

/**
 * The row of headline numbers under the identity band. Rendered as one
 * divided panel so the numbers read as a single set rather than loose tiles.
 */
export function ProfileStatStrip({ stats }: { stats: ProfileStat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 shadow-card sm:grid-cols-3 lg:grid-cols-6">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <div key={stat.label} className="bg-white px-4 py-3.5 sm:px-5">
            <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">
              <Icon className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span className="truncate">{stat.label}</span>
            </dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
              {stat.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/* ── Portfolio projects ───────────────────────────────────────────────── */

export interface ProfileProject {
  id: string;
  title: string;
  slug: string;
  summary: string;
  tags: string[] | null;
}

/**
 * A project tile. The summary is clamped to two lines so a long description
 * cannot break the grid rhythm.
 */
export function ProfileProjectCard({ project }: { project: ProfileProject }) {
  return (
    <Link
      href={`/projects/${project.slug}`}
      className="group flex flex-col rounded-xl border border-slate-200 bg-white p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
    >
      <h3 className="text-sm font-semibold leading-5 text-slate-900 group-hover:text-emerald-700">
        {project.title}
      </h3>
      <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-slate-600">
        {project.summary}
      </p>
      {(project.tags ?? []).length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1">
          {(project.tags ?? []).slice(0, 4).map((tag: string) => (
            <Badge key={tag} variant="muted">
              {tag}
            </Badge>
          ))}
        </div>
      ) : null}
    </Link>
  );
}

/* ── Competition record ───────────────────────────────────────────────── */

function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "None";
  }
  return Number(value).toLocaleString("en-NG", { maximumFractionDigits: 4 });
}

/** Rank marker: the top three get the strongest green treatment. */
function RankBadge({ rank }: { rank: number | null }) {
  if (!rank) {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-sm font-semibold tabular-nums text-slate-400">
        None
      </span>
    );
  }

  const tone =
    rank === 1
      ? "bg-emerald-600 text-white shadow-sm"
      : rank === 2
        ? "bg-emerald-100 text-emerald-800 ring-1 ring-inset ring-emerald-300"
        : rank === 3
          ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
          : "bg-slate-100 text-slate-600";

  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold tabular-nums ${tone}`}
      title={`Ranked ${rank}`}
    >
      {rank}
    </span>
  );
}

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  upcoming: "Upcoming",
  open: "Open",
  closed: "Closed",
  judging: "Judging",
  completed: "Completed",
};

/**
 * One row of the competition record: the rank, the competition and the
 * scored result. Everything here is derived from the public leaderboard, so
 * it is safe to show on any profile.
 */
export function ProfileCompetitionRowItem({
  result,
}: {
  result: ProfileCompetitionResult;
}) {
  const metric = result.evaluation_metric
    ? result.evaluation_metric.toUpperCase()
    : "Score";
  const direction =
    result.evaluation_direction === "minimize" ? "lower is better" : "higher is better";

  return (
    <li>
      <Link
        href={`/competitions/${result.competition_slug}`}
        className="flex items-start gap-3 rounded-xl border border-transparent p-3 transition-colors hover:border-slate-200 hover:bg-slate-50"
      >
        <RankBadge rank={result.rank} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="truncate text-sm font-semibold text-slate-900">
              {result.competition_title}
            </h3>
            <Badge variant="outline" className="shrink-0">
              {STATUS_LABELS[result.competition_status] ?? result.competition_status}
            </Badge>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
            <span>
              {metric} · {direction}
            </span>
            {result.submission_count ? (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>
                  {formatNumber(result.submission_count)}{" "}
                  {result.submission_count === 1 ? "submission" : "submissions"}
                </span>
              </>
            ) : null}
            {result.last_submission_at ? (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>{formatDate(result.last_submission_at)}</span>
              </>
            ) : null}
            {result.total_ranked ? (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>of {formatNumber(result.total_ranked)} ranked</span>
              </>
            ) : null}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">
            Best score
          </div>
          <div className="mt-0.5 text-sm font-semibold tabular-nums text-emerald-700">
            {formatScore(result.best_score)}
          </div>
        </div>
      </Link>
    </li>
  );
}

/* ── Datasets shared ──────────────────────────────────────────────────── */

export interface ProfileDataset {
  id: string;
  title: string;
  slug: string;
  category: string | null;
  download_count: number | null;
  created_at: string | null;
}

/** A compact list of the datasets a member has shared. */
export function ProfileDatasetList({
  datasets,
}: {
  datasets: ProfileDataset[];
}) {
  if (datasets.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No approved datasets yet. Datasets appear here once a moderator
        approves them.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-100">
      {datasets.map((dataset) => (
        <li key={dataset.id}>
          <Link
            href={`/datasets/${dataset.slug}`}
            className="group flex items-start gap-3 py-3 first:pt-0 last:pb-0"
          >
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 transition-colors group-hover:bg-emerald-100">
              <Database className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-slate-900 group-hover:text-emerald-700">
                {dataset.title}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                {dataset.category ? (
                  <span className="truncate">{dataset.category}</span>
                ) : null}
                {dataset.download_count ? (
                  <>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      {formatNumber(dataset.download_count)} downloads
                    </span>
                  </>
                ) : null}
                {dataset.created_at ? (
                  <>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span>{formatDate(dataset.created_at)}</span>
                  </>
                ) : null}
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Empty-state used by the activity tabs. */
export function ProfileActivityEmpty({
  icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <EmptyState icon={icon} title={title} description={description} action={action} />
  );
}
