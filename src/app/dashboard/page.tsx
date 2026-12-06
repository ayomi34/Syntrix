import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  Database,
  FolderKanban,
  Sparkles,
  Trophy,
  Upload,
  UserCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { AccountPanel } from "@/components/dashboard/account-panel";
import { AccountStat } from "@/components/dashboard/account-stat";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatNumber, formatRelative } from "@/lib/format";
import type { ReputationEntry } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard" };

export const dynamic = "force-dynamic";

type ActivityItem = {
  id: string;
  kind: "Dataset" | "Submission" | "Project";
  title: string;
  href: string;
  date: string;
  status: string;
  statusVariant: "default" | "muted" | "warning" | "destructive";
  score?: number | null;
};

export default async function DashboardPage() {
  const session = await requireSession();
  const supabase = createClient();
  const userId = session.profile.id;

  const [
    datasetsResult,
    submissionsResult,
    projectsResult,
    enrollmentsResult,
    certificatesResult,
    notificationsResult,
    publishedDatasetsResult,
    scoredSubmissionsResult,
  ] = supabase
    ? await Promise.all([
        supabase
          .from("datasets")
          .select("id, status, title, slug, created_at", { count: "exact" })
          .eq("uploaded_by", userId)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("submissions")
          .select(
            "id, score, status, created_at, competitions(title, slug)",
            { count: "exact" }
          )
          .eq("profile_id", userId)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("projects")
          .select("id, title, slug, status, created_at", { count: "exact" })
          .eq("owner_id", userId)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("enrollments")
          .select("id, progress_pct, enrolled_at, courses(title, slug)", {
            count: "exact",
          })
          .eq("profile_id", userId)
          .order("enrolled_at", { ascending: false })
          .limit(4),
        supabase
          .from("certificates")
          .select("id, title, code, issued_at", { count: "exact" })
          .eq("profile_id", userId)
          .order("issued_at", { ascending: false })
          .limit(4),
        supabase
          .from("notifications")
          .select("id, title, body, link, created_at, is_read")
          .eq("profile_id", userId)
          .order("created_at", { ascending: false })
          .limit(4),
        supabase
          .from("datasets")
          .select("id", { count: "exact", head: true })
          .eq("uploaded_by", userId)
          .eq("status", "approved"),
        supabase
          .from("submissions")
          .select("id", { count: "exact", head: true })
          .eq("profile_id", userId)
          .eq("status", "scored"),
      ])
    : [];

  const datasets = datasetsResult?.data ?? [];
  const submissions = (submissionsResult?.data ?? []) as unknown as {
    id: string;
    score: number | null;
    status: string;
    created_at: string;
    competitions: { title: string; slug: string } | null;
  }[];
  const projects = projectsResult?.data ?? [];
  const enrollments = (enrollmentsResult?.data ?? []) as unknown as {
    id: string;
    progress_pct: number;
    enrolled_at: string;
    courses: { title: string; slug: string } | null;
  }[];
  const notifications = notificationsResult?.data ?? [];

  const activity: ActivityItem[] = [
    ...submissions.map((sub) => ({
      id: `sub-${sub.id}`,
      kind: "Submission" as const,
      title: sub.competitions?.title ?? "Competition submission",
      href: sub.competitions
        ? `/competitions/${sub.competitions.slug}`
        : "/dashboard/competitions",
      date: sub.created_at,
      status: sub.status,
      statusVariant:
        sub.status === "scored"
          ? ("default" as const)
          : sub.status === "failed"
            ? ("destructive" as const)
            : ("muted" as const),
      score: sub.score,
    })),
    ...datasets.map((dataset) => ({
      id: `ds-${dataset.id}`,
      kind: "Dataset" as const,
      title: dataset.title,
      href: `/datasets/${dataset.slug}`,
      date: dataset.created_at,
      status: dataset.status,
      statusVariant:
        dataset.status === "approved"
          ? ("default" as const)
          : dataset.status === "rejected"
            ? ("destructive" as const)
            : ("warning" as const),
    })),
    ...projects.map((project) => ({
      id: `pr-${project.id}`,
      kind: "Project" as const,
      title: project.title,
      href: `/projects/${project.slug}`,
      date: project.created_at,
      status: project.status,
      statusVariant:
        project.status === "published" ? ("default" as const) : ("muted" as const),
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const publishedDatasets = publishedDatasetsResult?.count ?? 0;
  const scoredSubmissions = scoredSubmissionsResult?.count ?? 0;
  const certificateCount = certificatesResult?.count ?? 0;

  const [reputationResult, completenessResult] = supabase
    ? await Promise.all([
        supabase.rpc("my_reputation"),
        supabase.rpc("profile_completeness", { target_profile: userId }),
      ])
    : [{ data: [] }, { data: [] }];

  const reputationEntries = (reputationResult.data ?? []) as unknown as ReputationEntry[];
  const completeness = (completenessResult.data ?? []) as unknown as {
    complete: boolean;
    missing: string[];
    percentage: number;
  }[];
  const profileStatus = completeness[0];

  const stats = [
    {
      label: "Datasets",
      value: datasetsResult?.count ?? 0,
      hint: `${publishedDatasets} published`,
      icon: Database,
      href: "/dashboard/datasets",
    },
    {
      label: "Competitions",
      value: submissionsResult?.count ?? 0,
      hint: `${scoredSubmissions} scored`,
      icon: Trophy,
      href: "/dashboard/competitions",
    },
    {
      label: "Learning",
      value: enrollmentsResult?.count ?? 0,
      hint: `${certificateCount} certificate${certificateCount === 1 ? "" : "s"}`,
      icon: BookOpen,
      href: "/dashboard/learning",
    },
    {
      label: "Projects",
      value: projectsResult?.count ?? 0,
      hint: `${formatNumber(session.profile.points ?? 0)} reputation pts`,
      icon: FolderKanban,
      href: "/dashboard/projects",
    },
  ];

  const firstName = (session.profile.full_name || session.profile.username).split(
    " "
  )[0];

  const profilePanel = profileStatus && !profileStatus.complete ? (
    <AccountPanel
      title="Complete your profile"
      description={`${profileStatus.percentage}% ready`}
      icon={<UserCheck className="h-4 w-4 text-emerald-600" />}
      action={{ href: "/dashboard/profile", label: "Edit" }}
      bodyClassName="p-3.5 sm:p-4"
    >
      <Progress value={profileStatus.percentage} />
      <div className="mt-3 flex flex-wrap gap-1.5">
        {profileStatus.missing.map((item) => (
          <span
            key={item}
            className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800"
          >
            + {item}
          </span>
        ))}
      </div>
    </AccountPanel>
  ) : null;

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Tier 1: Dark-green dotted welcome & quick actions bar */}
      <section className="overflow-hidden rounded-xl border border-emerald-900 bg-emerald-950 bg-green-dots px-4 py-4 text-white shadow-card sm:p-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-emerald-300 sm:text-[11px]">
                Workspace overview
              </span>
              {profileStatus && !profileStatus.complete ? (
                <Link
                  href="/dashboard/profile"
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white transition-colors hover:bg-white/20"
                >
                  Profile {profileStatus.percentage}% complete
                  <ArrowRight className="h-3 w-3" />
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  Profile complete
                </span>
              )}
            </div>

            <h1 className="mt-1.5 text-lg font-semibold tracking-tight text-white sm:text-2xl">
              Welcome back, {firstName}
            </h1>
            <p className="mt-1 max-w-xl text-[13px] leading-5 text-white/80 sm:text-sm">
              {session.profile.professional_title
                ? `${session.profile.professional_title} · ${session.profile.country}${
                    session.profile.state ? `, ${session.profile.state}` : ""
                  }`
                : "Manage your datasets, competition submissions, courses and research in one organised workspace."}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <Button
              asChild
              size="sm"
              className="w-full bg-white px-2 text-emerald-950 hover:bg-emerald-50 sm:w-auto sm:px-3"
            >
              <Link href="/datasets/new">
                <Upload className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  <span className="sm:hidden">Upload</span>
                  <span className="hidden sm:inline">Upload dataset</span>
                </span>
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="w-full border-white/25 bg-white/5 px-2 text-white hover:border-white/40 hover:bg-white/15 hover:text-white sm:w-auto sm:px-3"
            >
              <Link href="/competitions">
                <Trophy className="h-4 w-4 shrink-0" />
                <span className="truncate">Compete</span>
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="w-full border-white/25 bg-white/5 px-2 text-white hover:border-white/40 hover:bg-white/15 hover:text-white sm:w-auto sm:px-3"
            >
              <Link href="/ai">
                <Bot className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  <span className="sm:hidden">AI</span>
                  <span className="hidden sm:inline">AI Assistant</span>
                </span>
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Tier 2: Profile readiness — first thing under the hero on phones */}
      <div className="sm:hidden">{profilePanel}</div>

      {/* Tier 3: Balanced 4-column KPI strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <AccountStat
            key={stat.label}
            label={stat.label}
            value={formatNumber(stat.value)}
            hint={stat.hint}
            icon={stat.icon}
            href={stat.href}
          />
        ))}
      </div>

      {/* Tier 4: Clean two-column workspace */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
        {/* Primary Column: Active Work */}
        <div className="space-y-3 sm:space-y-4">
          <AccountPanel
            title="Active learning"
            description="Courses currently in progress"
            icon={<BookOpen className="h-4 w-4 text-emerald-600" />}
            action={{ href: "/dashboard/learning", label: "All learning" }}
            bodyClassName="p-3 sm:p-4"
          >
            {enrollments.length === 0 ? (
              <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    No active courses yet
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Start a structured course in Python, SQL, statistics or ML.
                  </p>
                </div>
                <Button asChild size="sm" className="shrink-0">
                  <Link href="/learning">Browse courses</Link>
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {enrollments.map((enrollment) => (
                  <li key={enrollment.id}>
                    <Link
                      href={`/learning/${enrollment.courses?.slug ?? ""}`}
                      className="group block rounded-lg px-2 py-2.5 transition-colors hover:bg-slate-50"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-sm font-medium text-slate-900 group-hover:text-emerald-700">
                          {enrollment.courses?.title ?? "Course"}
                        </span>
                        <span className="shrink-0 text-xs font-semibold text-emerald-700">
                          {enrollment.progress_pct}%
                        </span>
                      </div>
                      <Progress value={enrollment.progress_pct} className="mt-2" />
                      <p className="mt-1 text-[11px] text-slate-400">
                        Enrolled {formatDate(enrollment.enrolled_at)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </AccountPanel>

          <AccountPanel
            title="Recent activity"
            description="Your latest submissions, dataset uploads and projects"
            icon={<Clock className="h-4 w-4 text-emerald-600" />}
            bodyClassName="p-3 sm:p-4"
          >
            {activity.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
                <p className="text-sm font-medium text-slate-900">
                  Your workspace timeline is ready
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-500">
                  Upload an attributed dataset, submit to an open competition or
                  publish a portfolio project to see activity here.
                </p>
                <div className="mt-3.5 flex flex-wrap justify-center gap-2">
                  <Button asChild size="sm">
                    <Link href="/datasets/new">Upload dataset</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/projects/new">Publish project</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {activity.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-slate-50"
                    >
                      <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                        <Badge
                          variant="outline"
                          className="hidden shrink-0 sm:inline-flex"
                        >
                          {item.kind}
                        </Badge>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium text-slate-900 sm:text-sm">
                            {item.title}
                          </span>
                          <span className="block text-[11px] text-slate-400">
                            <span className="sm:hidden">{item.kind} · </span>
                            {formatRelative(item.date)}
                          </span>
                        </span>
                      </div>
                      <span className="shrink-0">
                        {item.score !== undefined && item.score !== null ? (
                          <span className="text-sm font-semibold text-emerald-700">
                            {Number(item.score).toLocaleString("en-NG", {
                              maximumFractionDigits: 4,
                            })}
                          </span>
                        ) : (
                          <Badge variant={item.statusVariant}>{item.status}</Badge>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </AccountPanel>
        </div>

        {/* Secondary Column: Inbox & Reputation */}
        <div className="space-y-3 sm:space-y-4">
          <div className="hidden sm:block">{profilePanel}</div>

          <AccountPanel
            title="Notifications"
            icon={<Bell className="h-4 w-4 text-emerald-600" />}
            action={{ href: "/notifications", label: "Inbox" }}
            bodyClassName="p-3 sm:p-4"
          >
            {notifications.length === 0 ? (
              <p className="py-3 text-center text-xs text-slate-500">
                You are all caught up — no new notifications.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {notifications.map((notification) => (
                  <li key={notification.id}>
                    <Link
                      href={notification.link ?? "/notifications"}
                      className={`block rounded-lg px-3 py-2 transition-colors ${
                        notification.is_read
                          ? "hover:bg-slate-50"
                          : "bg-emerald-50 hover:bg-emerald-100"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {notification.title}
                        </span>
                        {!notification.is_read ? (
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                        ) : null}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-slate-600">
                        {notification.body}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {formatRelative(notification.created_at)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </AccountPanel>

          <AccountPanel
            title="Reputation"
            description={`${formatNumber(session.profile.points ?? 0)} total points`}
            icon={<Sparkles className="h-4 w-4 text-emerald-600" />}
            action={{
              href: `/people/${session.profile.username}`,
              label: "Public profile",
            }}
            bodyClassName="p-3 sm:p-4"
          >
            {reputationEntries.length === 0 ? (
              <p className="text-xs leading-5 text-slate-500">
                Earn reputation points by completing your profile, passing course
                assessments and publishing approved datasets.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {reputationEntries.slice(0, 4).map((entry, index) => (
                  <li
                    key={`${entry.rule_key}-${entry.created_at}-${index}`}
                    className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-900">
                        {entry.rule_label}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {formatDate(entry.created_at)}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-emerald-700">
                      +{formatNumber(entry.rule_points)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </AccountPanel>
        </div>
      </div>
    </div>
  );
}
