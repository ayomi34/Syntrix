import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Database,
  FileUp,
  FolderKanban,
  Trophy,
  Upload,
  UserPlus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Dashboard" };

export const dynamic = "force-dynamic";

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
  ] = supabase
    ? await Promise.all([
        supabase.from("datasets").select("id, status, title, slug, created_at", { count: "exact" }).eq("uploaded_by", userId).order("created_at", { ascending: false }).limit(3),
        supabase.from("submissions").select("id, score, status, created_at, competitions(title, slug)", { count: "exact" }).eq("profile_id", userId).order("created_at", { ascending: false }).limit(3),
        supabase.from("projects").select("id, title, slug, status, created_at", { count: "exact" }).eq("owner_id", userId).order("created_at", { ascending: false }).limit(3),
        supabase.from("enrollments").select("id, progress_pct, enrolled_at, courses(title, slug)", { count: "exact" }).eq("profile_id", userId).order("enrolled_at", { ascending: false }).limit(3),
        supabase.from("certificates").select("id, title, code, issued_at", { count: "exact" }).eq("profile_id", userId).order("issued_at", { ascending: false }).limit(3),
        supabase.from("notifications").select("id, title, body, link, created_at, is_read").eq("profile_id", userId).order("created_at", { ascending: false }).limit(4),
      ])
    : [];

  const stats = [
    { label: "Datasets", count: datasetsResult?.count ?? 0, href: "/dashboard/datasets", icon: Database },
    { label: "Submissions", count: submissionsResult?.count ?? 0, href: "/dashboard/competitions", icon: Trophy },
    { label: "Projects", count: projectsResult?.count ?? 0, href: "/dashboard/projects", icon: FolderKanban },
    { label: "Certificates", count: certificatesResult?.count ?? 0, href: "/dashboard/learning", icon: BookOpen },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Welcome back, {session.profile.full_name || session.profile.username}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {session.profile.professional_title
            ? `${session.profile.professional_title} · `
            : ""}
          {session.profile.country}
          {session.profile.state ? `, ${session.profile.state}` : ""} ·{" "}
          <span className="font-medium text-emerald-700">
            {formatNumber(session.profile.points)} points
          </span>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="rounded-xl border border-slate-200 bg-white shadow-card p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
          >
            <stat.icon className="h-5 w-5 text-emerald-600" />
            <div className="mt-2 text-2xl font-semibold text-slate-900">
              {stat.count}
            </div>
            <div className="text-xs text-slate-500">{stat.label}</div>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent activity</h2>
          </div>
          <div className="mt-3 space-y-2">
            {(submissionsResult?.data ?? []).map((sub) => (
              <div
                key={sub.id}
                className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900">
                    {(sub.competitions as unknown as { title: string } | null)?.title ??
                      "Competition submission"}
                  </div>
                  <div className="text-xs text-slate-500">
                    {formatDate(sub.created_at)}
                  </div>
                </div>
                <Badge variant={sub.status === "scored" ? "default" : "muted"}>
                  {sub.status === "scored" && sub.score !== null
                    ? `Score ${Number(sub.score).toLocaleString("en-NG", { maximumFractionDigits: 4 })}`
                    : sub.status}
                </Badge>
              </div>
            ))}
            {(datasetsResult?.data ?? []).map((dataset) => (
              <div
                key={dataset.id}
                className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-4 py-3"
              >
                <div className="min-w-0">
                  <Link
                    href={`/datasets/${dataset.slug}`}
                    className="truncate text-sm font-medium text-slate-900 hover:text-emerald-700"
                  >
                    {dataset.title}
                  </Link>
                  <div className="text-xs text-slate-500">{formatDate(dataset.created_at)}</div>
                </div>
                <Badge variant={dataset.status === "approved" ? "default" : "warning"}>
                  {dataset.status}
                </Badge>
              </div>
            ))}
            {(submissionsResult?.data ?? []).length === 0 &&
            (datasetsResult?.data ?? []).length === 0 ? (
              <p className="rounded-md border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-sm text-slate-500">
                No activity yet. Your submissions and uploads will appear here.
              </p>
            ) : null}
          </div>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900">Notifications</h2>
          <div className="mt-3 space-y-2">
            {(notificationsResult?.data ?? []).map((notification) => (
              <div
                key={notification.id}
                className={`rounded-md border px-4 py-3 ${
                  notification.is_read
                    ? "border-slate-200 bg-white"
                    : "border-emerald-200 bg-emerald-50"
                }`}
              >
                <div className="text-sm font-medium text-slate-900">
                  {notification.link ? (
                    <Link href={notification.link} className="hover:text-emerald-700">
                      {notification.title}
                    </Link>
                  ) : (
                    notification.title
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-600">{notification.body}</div>
              </div>
            ))}
            {(notificationsResult?.data ?? []).length === 0 ? (
              <p className="rounded-md border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-sm text-slate-500">
                No notifications yet.
              </p>
            ) : null}
            <Link
              href="/notifications"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
            >
              All notifications <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </section>
      </div>

      <section>
        <h2 className="text-base font-semibold text-slate-900">Quick actions</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Button asChild variant="outline" className="justify-start">
            <Link href="/datasets/new">
              <Upload className="h-4 w-4" />
              Upload a dataset
            </Link>
          </Button>
          <Button asChild variant="outline" className="justify-start">
            <Link href="/competitions">
              <FileUp className="h-4 w-4" />
              Find a competition
            </Link>
          </Button>
          <Button asChild variant="outline" className="justify-start">
            <Link href="/people">
              <UserPlus className="h-4 w-4" />
              Follow professionals
            </Link>
          </Button>
        </div>
      </section>

      <section>
        <h2 className="text-base font-semibold text-slate-900">Learning in progress</h2>
        <div className="mt-3 space-y-2">
          {(enrollmentsResult?.data ?? []).map((enrollment) => {
            const course = enrollment.courses as unknown as { title: string; slug: string } | null;
            return (
              <Link
                key={enrollment.id}
                href={`/learning/${course?.slug ?? ""}`}
                className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-4 py-3 hover:border-emerald-300"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    {course?.title ?? "Course"}
                  </div>
                  <div className="text-xs text-slate-500">
                    {enrollment.progress_pct}% complete
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            );
          })}
          {(enrollmentsResult?.data ?? []).length === 0 ? (
            <p className="rounded-md border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-sm text-slate-500">
              Not enrolled in any course yet.{" "}
              <Link href="/learning" className="font-medium text-emerald-700 hover:underline">
                Browse the learning centre
              </Link>
              .
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
