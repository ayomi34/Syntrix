import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { EmptyState } from "@/components/shared/empty-state";
import { requireInstructor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCourseById } from "@/lib/learning";
import { formatDate, formatRelative } from "@/lib/format";

export const metadata: Metadata = { title: "Course students" };

export const dynamic = "force-dynamic";

type StudentRow = {
  id: string;
  profile_id: string;
  progress_pct: number;
  status: string;
  enrolled_at: string;
  completed_at: string | null;
  last_accessed_at: string | null;
  profiles: {
    full_name: string;
    username: string;
    professional_title: string | null;
    country: string | null;
  } | null;
};

export default async function CourseStudentsPage({ params }: { params: { id: string } }) {
  const session = await requireInstructor();
  const supabase = createClient()!;
  const course = await getCourseById(supabase, params.id);
  if (!course) notFound();

  const isAdmin = ["admin", "super_admin"].includes(session.profile.role);
  if (course.instructor_id !== session.user.id && !isAdmin) notFound();

  const [{ data: enrollmentData }, { data: attemptData }, { data: certificateData }] = await Promise.all([
    supabase
      .from("enrollments")
      .select(
        "id, profile_id, progress_pct, status, enrolled_at, completed_at, last_accessed_at, profiles:profile_id(full_name, username, professional_title, country)"
      )
      .eq("course_id", course.id)
      .order("enrolled_at", { ascending: false }),
    supabase
      .from("quiz_attempts")
      .select("profile_id, percentage, passed, submitted_at")
      .eq("course_id", course.id)
      .order("submitted_at", { ascending: false }),
    supabase.from("certificates").select("profile_id, code").eq("course_id", course.id),
  ]);

  const students = (enrollmentData ?? []) as unknown as StudentRow[];
  const attempts = (attemptData ?? []) as { profile_id: string; percentage: number; passed: boolean; submitted_at: string }[];
  const certificates = new Map(
    ((certificateData ?? []) as { profile_id: string; code: string }[]).map((row) => [row.profile_id, row.code])
  );

  // Best attempt and latest attempt per learner — both come from real rows.
  const bestAttempt = new Map<string, number>();
  const latestAttempt = new Map<string, { percentage: number; passed: boolean; submitted_at: string }>();
  for (const attempt of attempts) {
    const best = bestAttempt.get(attempt.profile_id) ?? 0;
    if (Number(attempt.percentage) > best) bestAttempt.set(attempt.profile_id, Number(attempt.percentage));
    if (!latestAttempt.has(attempt.profile_id)) {
      latestAttempt.set(attempt.profile_id, {
        percentage: Number(attempt.percentage),
        passed: attempt.passed,
        submitted_at: attempt.submitted_at,
      });
    }
  }

  const active = students.filter((student) => student.status === "active");
  const completed = students.filter((student) => student.completed_at);
  const averageProgress = active.length
    ? Math.round(active.reduce((sum, student) => sum + student.progress_pct, 0) / active.length)
    : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href={`/instructor/courses/${course.id}`}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-emerald-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to course
          </Link>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">{course.title}</h2>
          <p className="text-xs text-slate-500">
            {active.length} active · {completed.length} completed · {averageProgress}% average progress
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={`/learning/${course.slug}`}>Open public page</Link>
        </Button>
      </div>

      {students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No students yet"
          description="Learners appear here the moment they enrol. Publish the course and share its link to get started."
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-card md:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Progress</th>
                  <th className="px-4 py-3 font-medium">Last active</th>
                  <th className="px-4 py-3 font-medium">Assessment</th>
                  <th className="px-4 py-3 font-medium">Certificate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((student) => {
                  const attempt = latestAttempt.get(student.profile_id);
                  return (
                    <tr key={student.id} className="align-top">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {student.profiles?.full_name ?? "SYNTRIX learner"}
                          {student.status === "withdrawn" ? (
                            <Badge variant="warning" className="ml-2">
                              Withdrawn
                            </Badge>
                          ) : null}
                        </p>
                        <p className="text-xs text-slate-500">
                          @{student.profiles?.username ?? "learner"}
                          {student.profiles?.country ? ` · ${student.profiles.country}` : ""}
                        </p>
                        <p className="text-[11px] text-slate-400">Enrolled {formatDate(student.enrolled_at)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="w-32">
                          <Progress value={student.progress_pct} />
                          <p className="mt-1 text-xs text-slate-500">{student.progress_pct}%</p>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {student.last_accessed_at ? formatRelative(student.last_accessed_at) : "None"}
                        {student.completed_at ? (
                          <p className="text-[11px] font-medium text-emerald-700">
                            Completed {formatDate(student.completed_at)}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {attempt ? (
                          <>
                            <span className="font-semibold text-slate-900">{attempt.percentage.toFixed(0)}%</span>
                            <span className="ml-1">
                              {attempt.passed ? (
                                <Badge variant="default">Passed</Badge>
                              ) : (
                                <Badge variant="warning">Not passed</Badge>
                              )}
                            </span>
                            <p className="text-[11px] text-slate-400">
                              Best {bestAttempt.get(student.profile_id)?.toFixed(0) ?? 0}% ·{" "}
                              {formatRelative(attempt.submitted_at)}
                            </p>
                          </>
                        ) : (
                          <span className="text-slate-400">No attempt</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {certificates.has(student.profile_id) ? (
                          <Link
                            href={`/certificates/${certificates.get(student.profile_id)}`}
                            className="font-mono text-[11px] text-emerald-700 hover:underline"
                          >
                            {certificates.get(student.profile_id)}
                          </Link>
                        ) : (
                          <span className="text-slate-400">None</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="space-y-2 md:hidden">
            {students.map((student) => {
              const attempt = latestAttempt.get(student.profile_id);
              return (
                <li key={student.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {student.profiles?.full_name ?? "SYNTRIX learner"}
                      </p>
                      <p className="text-xs text-slate-500">@{student.profiles?.username ?? "learner"}</p>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700">{student.progress_pct}%</span>
                  </div>
                  <Progress value={student.progress_pct} className="mt-2" />
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    {student.last_accessed_at ? `Last active ${formatRelative(student.last_accessed_at)}` : "Not started"}
                    {attempt ? ` · ${attempt.percentage.toFixed(0)}% on the assessment` : " · no attempt"}
                  </p>
                  {certificates.has(student.profile_id) ? (
                    <Link
                      href={`/certificates/${certificates.get(student.profile_id)}`}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700"
                    >
                      <Download className="h-3 w-3" /> Certificate
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
