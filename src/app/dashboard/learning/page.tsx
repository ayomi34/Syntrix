import type { Metadata } from "next";
import Link from "next/link";
import { Award, BookOpen, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { EmptyState } from "@/components/shared/empty-state";
import { AccountHeader } from "@/components/dashboard/account-header";
import { AccountPanel } from "@/components/dashboard/account-panel";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "My learning" };

export const dynamic = "force-dynamic";

export default async function MyLearningPage() {
  const session = await requireSession();
  const supabase = createClient();
  const userId = session.profile.id;

  const [{ data: enrollmentData }, { data: certificateData }] = await Promise.all([
    supabase!
      .from("enrollments")
      .select(
        "id, progress_pct, enrolled_at, completed_at, courses(title, slug, level, duration_hours)"
      )
      .eq("profile_id", userId)
      .order("enrolled_at", { ascending: false }),
    supabase!
      .from("certificates")
      .select("id, code, title, issued_at")
      .eq("profile_id", userId)
      .order("issued_at", { ascending: false }),
  ]);

  const enrollments = (enrollmentData ?? []) as unknown as {
    id: string;
    progress_pct: number;
    enrolled_at: string;
    completed_at: string | null;
    courses: {
      title: string;
      slug: string;
      level: string;
      duration_hours: number;
    } | null;
  }[];
  const certificates = certificateData ?? [];

  const completed = enrollments.filter((e) => e.completed_at).length;
  const inProgress = enrollments.length - completed;
  const averageProgress = enrollments.length
    ? Math.round(
        enrollments.reduce((sum, e) => sum + (e.progress_pct ?? 0), 0) /
          enrollments.length
      )
    : 0;

  return (
    <div className="space-y-6">
      <AccountHeader
        eyebrow="Your work"
        title="My learning"
        description="Course progress and the certificates you have earned through verified completion."
        actions={
          <Button asChild size="sm">
            <Link href="/learning">Browse courses</Link>
          </Button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            Enrolled
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatNumber(enrollments.length)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            Completed
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatNumber(completed)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            Certificates
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {formatNumber(certificates.length)}
          </p>
        </div>
      </div>

      <AccountPanel
        title="Enrolled courses"
        description={
          inProgress > 0
            ? `${inProgress} course${inProgress === 1 ? "" : "s"} in progress · ${averageProgress}% average completion.`
            : "Every course you are enrolled in, with lesson-by-lesson progress."
        }
        icon={<BookOpen className="h-4 w-4 text-emerald-600" />}
        bodyClassName="p-2 sm:p-3"
      >
        {enrollments.length === 0 ? (
          <div className="px-3 py-6">
            <EmptyState
              icon={BookOpen}
              title="No course enrolments"
              description="Start a course in the Learning Centre. Progress is tracked lesson by lesson and certificates issue at 100% completion."
              action={
                <Button asChild>
                  <Link href="/learning">Open learning centre</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <ul className="space-y-1">
            {enrollments.map((enrollment) => (
              <li key={enrollment.id}>
                <Link
                  href={`/learning/${enrollment.courses?.slug ?? ""}`}
                  className="group block rounded-lg px-3 py-3 transition-colors hover:bg-slate-50"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900 group-hover:text-emerald-700">
                        {enrollment.courses?.title ?? "Course"}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        {enrollment.courses?.level ? (
                          <Badge variant="muted">
                            {enrollment.courses.level.charAt(0).toUpperCase() +
                              enrollment.courses.level.slice(1)}
                          </Badge>
                        ) : null}
                        {enrollment.courses?.duration_hours ? (
                          <span>{enrollment.courses.duration_hours} hours</span>
                        ) : null}
                        <span>Enrolled {formatDate(enrollment.enrolled_at)}</span>
                        {enrollment.completed_at ? (
                          <span className="font-medium text-emerald-700">
                            Completed {formatDate(enrollment.completed_at)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-emerald-700">
                      {enrollment.progress_pct}%
                    </span>
                  </div>
                  <Progress value={enrollment.progress_pct} className="mt-2.5" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AccountPanel>

      <AccountPanel
        title="Certificates"
        description="Each certificate carries a unique verification code — no certificate is issued without real completion."
        icon={<Award className="h-4 w-4 text-emerald-600" />}
      >
        {certificates.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
            Certificates appear here when you complete a course.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {certificates.map((certificate) => (
              <li key={certificate.id}>
                <Link
                  href={`/certificates/${certificate.code}`}
                  target="_blank"
                  className="group flex h-full items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 transition-colors hover:border-emerald-300 hover:bg-emerald-100"
                >
                  <Award className="mt-0.5 h-7 w-7 shrink-0 text-emerald-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-emerald-900 group-hover:text-emerald-800">
                      {certificate.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-emerald-800">
                      Issued {formatDate(certificate.issued_at)}
                    </span>
                    <span className="mt-1 block font-mono text-[11px] text-emerald-700">
                      {certificate.code}
                    </span>
                  </span>
                  <ExternalLink className="h-4 w-4 shrink-0 text-emerald-500" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AccountPanel>
    </div>
  );
}
