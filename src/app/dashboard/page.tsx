import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Database,
  FolderKanban,
  Sparkles,
  Trophy,
  Upload,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { AccountHeader } from "@/components/dashboard/account-header";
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
  kind: "Dataset" | "Submission" | "Project" | "Course";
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
          .select(
            "id, progress_pct, enrolled_at, courses(title, slug)",
            { count: "exact" }
          )
          .eq("profile_id", userId)
          .order("enrolled_at", { ascending: false })
          .limit(4),
        supabase
          .from("certificates")
          .select("id, title, code, issued_at", { count: "exact" })
          .eq("profile_id", userId)
          .order("issued_at", { ascending: false })
          .limit(5),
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
  const certificates = certificatesResult?.data ?? [];
  const notifications = notificationsResult?.data ?? [];

  const activity: ActivityItem[] = [
    ...submissions.map((sub) => ({
      id: `sub-${sub.id}`,
      kind: "Submission" as const,
      title: sub.competitions?.title ?? "Competition submission",
      href: sub.competitions ? `/competitions/${sub.competitions.slug}` : "/dashboard/competitions",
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
        project.status === "published"
          ? ("default" as const)
          : ("muted" as const),
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8);

  const publishedDatasets = publishedDatasetsResult?.count ?? 0;
  const scoredSubmissions = scoredSubmissionsResult?.count ?? 0;

  // The reputation ledger and the profile-completeness check are real
  // database queries, so the numbers on this page come from the member's
  // own records.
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
      label: "Submissions",
      value: submissionsResult?.count ?? 0,
      hint: `${scoredSubmissions} scored`,
      icon: Trophy,
      href: "/dashboard/competitions",
    },
    {
      label: "Projects",
      value: projectsResult?.count ?? 0,
      hint: "Portfolio work",
      icon: FolderKanban,
      href: "/dashboard/projects",
    },
    {
      label: "Certificates",
      value: certificatesResult?.count ?? 0,
      hint: "Verified completion",
      icon: Award,
      href: "/dashboard/learning",
    },
    {
      label: "Reputation",
      value: session.profile.points ?? 0,
      hint: `${reputationEntries.length} award${reputationEntries.length === 1 ? "" : "s"}`,
      icon: Sparkles,
      href: `/people/${session.profile.username}`,
    },
  ];

  const firstName = (session.profile.full_name || session.profile.username).split(
    " "
  )[0];

  return (
    <div className="space-y-5 sm:space-y-6">
      <AccountHeader
        eyebrow="Account overview"
        title={`Welcome back, ${firstName}`}
        description={
          session.profile.professional_title
            ? `${session.profile.professional_title} · ${session.profile.country}${
                session.profile.state ? `, ${session.profile.state}` : ""
              }`
            : `Your work on SYNTRIX — datasets, submissions, projects and courses in one place.`
        }
        actions={
          <>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
            >
              <Link href="/dashboard/profile">
                <Sparkles className="h-4 w-4" />
                Edit profile
              </Link>
            </Button>
            <Button asChild size="sm" className="w-full sm:w-auto">
              <Link href={`/people/${session.profile.username}`}>
                Public profile
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </>
        }
      />

      {/* Stat tiles */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 lg:gap-4">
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

      <div className="grid gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* Continue learning */}
        <AccountPanel
          title="Continue learning"
          description="Pick up where you left off."
          icon={<BookOpen className="h-4 w-4 text-emerald-600" />}
          action={{ href: "/dashboard/learning", label: "All learning" }}
          bodyClassName="p-2 sm:p-3"
        >
          {enrollments.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-sm text-slate-500">
                You are not enrolled in a course yet.
              </p>
              <Button asChild size="sm" className="mt-4">
                <Link href="/learning">Browse courses</Link>
              </Button>
            </div>
          ) : (
            <ul className="space-y-1">
              {enrollments.map((enrollment) => (
                <li key={enrollment.id}>
                  <Link
                    href={`/learning/${enrollment.courses?.slug ?? ""}`}
                    className="group block rounded-lg px-3 py-3 transition-colors hover:bg-slate-50"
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
                    <p className="mt-1.5 text-xs text-slate-500">
                      Enrolled {formatDate(enrollment.enrolled_at)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </AccountPanel>

        {/* Notifications */}
        <AccountPanel
          title="Notifications"
          icon={<Sparkles className="h-4 w-4 text-emerald-600" />}
          action={{ href: "/notifications", label: "All" }}
          bodyClassName="p-2 sm:p-3"
        >
          {notifications.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-slate-500">
              No notifications yet.
            </p>
          ) : (
            <ul className="space-y-1">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <Link
                    href={notification.link ?? "/notifications"}
                    className={`block rounded-lg px-3 py-2.5 transition-colors ${
                      notification.is_read
                        ? "hover:bg-slate-50"
                        : "bg-emerald-50 hover:bg-emerald-100"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900">
                        {notification.title}
                      </span>
                      {!notification.is_read ? (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                      ) : null}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-slate-600">
                      {notification.body}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatRelative(notification.created_at)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </AccountPanel>
      </div>

      {/* Reputation and profile strength */}
      <div className="grid gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <AccountPanel
          title="Reputation"
          description="Points you have earned on SYNTRIX."
          icon={<Sparkles className="h-4 w-4 text-emerald-600" />}
          action={{
            href: `/people/${session.profile.username}`,
            label: "Public profile",
          }}
        >
          {reputationEntries.length === 0 ? (
            <p className="text-sm leading-6 text-slate-500">
              No points yet. Pass a course assessment, publish an approved
              dataset or complete your profile to start earning.
            </p>
          ) : (
            <ul className="-mx-3 divide-y divide-slate-100">
              {reputationEntries.slice(0, 5).map((entry, index) => (
                <li
                  key={`${entry.rule_key}-${entry.created_at}-${index}`}
                  className="flex items-start gap-3 px-3 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">
                      {entry.rule_label}
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-slate-500">
                      {entry.reason}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {formatDate(entry.created_at)}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-emerald-700">
                    +{formatNumber(entry.rule_points)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </AccountPanel>

        <AccountPanel
          title="Profile strength"
          description="A complete profile helps people find your work."
          icon={<Users className="h-4 w-4 text-emerald-600" />}
          action={{ href: "/dashboard/profile", label: "Edit profile" }}
        >
          {profileStatus ? (
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-2xl font-bold tracking-tight text-slate-900">
                  {profileStatus.percentage}%
                </span>
                <span className="text-xs text-slate-500">
                  {profileStatus.complete
                    ? "Complete"
                    : `${profileStatus.missing.length} item${
                        profileStatus.missing.length === 1 ? "" : "s"
                      } left`}
                </span>
              </div>
              <Progress value={profileStatus.percentage} className="mt-2" />
              {profileStatus.missing.length > 0 ? (
                <ul className="mt-4 space-y-1.5">
                  {profileStatus.missing.map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-2 text-sm text-slate-600"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                      Add your {item.toLowerCase()}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  Your profile is complete. You have earned the profile
                  completion points.
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Profile details unavailable.</p>
          )}
        </AccountPanel>
      </div>

      {/* Recent activity */}
      <AccountPanel
        title="Recent activity"
        description="Everything you have submitted, uploaded or published."
        icon={<Sparkles className="h-4 w-4 text-emerald-600" />}
        bodyClassName="p-2 sm:p-3"
      >
        {activity.length === 0 ? (
          <div className="px-3 py-10 text-center">
            <p className="text-sm text-slate-500">
              Nothing here yet. Your submissions, uploads and projects will appear
              as soon as you start.
            </p>
            <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
              <Button asChild size="sm" className="w-full sm:w-auto">
                <Link href="/datasets/new">
                  <Upload className="h-4 w-4" />
                  Upload a dataset
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="w-full sm:w-auto">
                <Link href="/competitions">
                  <Trophy className="h-4 w-4" />
                  Find a competition
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {activity.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="flex items-center justify-between gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-slate-50"
                >
                  <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    <Badge variant="outline" className="shrink-0">
                      {item.kind}
                    </Badge>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-900">
                        {item.title}
                      </span>
                      <span className="block text-xs text-slate-500">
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

      {/* Quick actions */}
      <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
        {[
          {
            href: "/datasets/new",
            icon: Upload,
            title: "Upload a dataset",
            text: "Share data you have the right to distribute.",
          },
          {
            href: "/competitions",
            icon: Trophy,
            title: "Find a competition",
            text: "Solve a real Nigerian problem.",
          },
          {
            href: "/projects/new",
            icon: FolderKanban,
            title: "Publish a project",
            text: "Build a portfolio recruiters can read.",
          },
          {
            href: "/people",
            icon: Users,
            title: "Find collaborators",
            text: "Follow analysts, researchers and builders.",
          },
        ].map((action) => (
          <Link
            key={action.href}
            href={action.href}
            className="group flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50">
              <action.icon className="h-4 w-4 text-emerald-600" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-slate-900 group-hover:text-emerald-700">
                {action.title}
              </span>
              <span className="mt-0.5 block text-xs leading-5 text-slate-500">
                {action.text}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
