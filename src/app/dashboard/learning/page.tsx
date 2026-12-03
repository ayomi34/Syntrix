import type { Metadata } from "next";
import Link from "next/link";
import { Award, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { EmptyState } from "@/components/shared/empty-state";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "My learning" };

export const dynamic = "force-dynamic";

export default async function MyLearningPage() {
  const session = await requireSession();
  const supabase = createClient();
  const userId = session.profile.id;

  const [{ data: enrollmentData }, { data: certificateData }] = await Promise.all([
    supabase!
      .from("enrollments")
      .select("id, progress_pct, enrolled_at, completed_at, courses(title, slug, level)")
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
    courses: { title: string; slug: string; level: string } | null;
  }[];
  const certificates = certificateData ?? [];

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My learning</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Course progress and certificates earned through verified completion.
          </p>
        </div>
        <Button asChild>
          <Link href="/learning">Browse courses</Link>
        </Button>
      </div>

      <section className="mt-8">
        <h2 className="text-base font-semibold text-slate-900">Enrolled courses</h2>
        <div className="mt-3 space-y-3">
          {enrollments.length === 0 ? (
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
          ) : (
            enrollments.map((enrollment) => (
              <div
                key={enrollment.id}
                className="rounded-xl border border-slate-200 bg-white shadow-card p-5"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <Link
                      href={`/learning/${enrollment.courses?.slug ?? ""}`}
                      className="text-sm font-semibold text-slate-900 hover:text-emerald-700"
                    >
                      {enrollment.courses?.title ?? "Course"}
                    </Link>
                    <div className="text-xs text-slate-500">
                      {enrollment.courses?.level
                        ? enrollment.courses.level.charAt(0).toUpperCase() +
                          enrollment.courses.level.slice(1)
                        : ""}
                      {" · "}
                      Enrolled {formatDate(enrollment.enrolled_at)}
                      {enrollment.completed_at
                        ? ` · Completed ${formatDate(enrollment.completed_at)}`
                        : ""}
                    </div>
                  </div>
                  <span className="text-sm font-medium text-emerald-700">
                    {enrollment.progress_pct}%
                  </span>
                </div>
                <Progress value={enrollment.progress_pct} className="mt-3" />
              </div>
            ))
          )}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-base font-semibold text-slate-900">Certificates</h2>
        <div className="mt-3 space-y-3">
          {certificates.length === 0 ? (
            <p className="rounded-md border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-sm text-slate-500">
              Certificates appear here when you complete a course. Each certificate
              carries a unique verification code — no certificate is issued without
              real completion.
            </p>
          ) : (
            certificates.map((certificate) => (
              <div
                key={certificate.id}
                className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <Award className="h-8 w-8 text-emerald-600" />
                  <div>
                    <div className="text-sm font-semibold text-emerald-900">
                      {certificate.title}
                    </div>
                    <div className="text-xs text-emerald-800">
                      Issued {formatDate(certificate.issued_at)} · Verification code{" "}
                      <span className="font-mono font-medium">{certificate.code}</span>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button asChild size="sm">
                    <Link href={`/certificates/${certificate.code}`} target="_blank">
                      Open certificate
                    </Link>
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
