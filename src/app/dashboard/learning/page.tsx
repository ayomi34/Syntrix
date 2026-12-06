import type { Metadata } from "next";
import Link from "next/link";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  GraduationCap,
  PlayCircle,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { EmptyState } from "@/components/shared/empty-state";
import { AccountHeader } from "@/components/dashboard/account-header";
import { AccountPanel } from "@/components/dashboard/account-panel";
import { AccountStat } from "@/components/dashboard/account-stat";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatNumber, formatRelative } from "@/lib/format";

export const metadata: Metadata = { title: "My learning" };

export const dynamic = "force-dynamic";

type EnrollmentRow = {
  id: string;
  progress_pct: number;
  enrolled_at: string;
  completed_at: string | null;
  last_accessed_at: string | null;
  last_lesson_id: string | null;
  status: "active" | "completed" | "withdrawn";
  courses: {
    id: string;
    title: string;
    slug: string;
    level: string;
    duration_hours: number;
    estimated_minutes: number;
    instructor_id: string | null;
  } | null;
};

export default async function MyLearningPage() {
  const session = await requireSession();
  const supabase = createClient();
  const userId = session.profile.id;

  const [{ data: enrollmentData }, { data: certificateData }, { data: attemptData }, { data: progressData }] =
    await Promise.all([
      supabase!
        .from("enrollments")
        .select(
          "id, progress_pct, enrolled_at, completed_at, last_accessed_at, last_lesson_id, status, courses(id, title, slug, level, duration_hours, estimated_minutes, instructor_id)"
        )
        .eq("profile_id", userId)
        .order("enrolled_at", { ascending: false }),
      supabase!
        .from("certificates")
        .select("id, code, title, issued_at, status, course_id")
        .eq("profile_id", userId)
        .order("issued_at", { ascending: false }),
      supabase!
        .from("quiz_attempts")
        .select(
          "id, course_id, quiz_id, score, total_points, percentage, passed, submitted_at, courses(title, slug)"
        )
        .eq("profile_id", userId)
        .order("submitted_at", { ascending: false }),
      supabase!
        .from("lesson_progress")
        .select("lesson_id, completed_at, last_accessed_at, lessons(id, title, module_id, duration_minutes, modules(course_id, courses(title, slug)))")
        .eq("profile_id", userId)
        .order("last_accessed_at", { ascending: false })
        .limit(8),
    ]);

  const enrollments = ((enrollmentData ?? []) as unknown as EnrollmentRow[]).filter(
    (row) => row.status !== "withdrawn"
  );
  const certificates = (certificateData ?? []) as {
    id: string;
    code: string;
    title: string;
    issued_at: string;
    status: "active" | "revoked";
    course_id: string | null;
  }[];
  const attempts = (attemptData ?? []) as unknown as {
    id: string;
    course_id: string;
    quiz_id: string;
    score: number;
    total_points: number;
    percentage: number;
    passed: boolean;
    submitted_at: string;
    courses: { title: string; slug: string } | null;
  }[];

  // Only the most recent attempt per course is worth showing in the list.
  const latestAttempts = attempts.filter(
    (attempt, index) => attempts.findIndex((other) => other.course_id === attempt.course_id) === index
  );
  const passedByCourse = new Set(attempts.filter((attempt) => attempt.passed).map((attempt) => attempt.course_id));

  const completed = enrollments.filter((row) => row.completed_at).length;
  const inProgress = enrollments.filter((row) => !row.completed_at).length;
  const averageProgress = enrollments.length
    ? Math.round(enrollments.reduce((sum, row) => sum + (row.progress_pct ?? 0), 0) / enrollments.length)
    : 0;
  const lessonsCompleted = ((progressData ?? []) as { completed_at: string | null }[]).filter(
    (row) => row.completed_at
  ).length;

  const recentLessons = ((progressData ?? []) as unknown as {
    lesson_id: string;
    completed_at: string | null;
    last_accessed_at: string;
    lessons: {
      id: string;
      title: string;
      duration_minutes: number;
      modules: { course_id: string; courses: { title: string; slug: string } | null } | null;
    } | null;
  }[]).filter((row) => row.lessons?.modules?.courses?.slug);

  // Assessments a learner can sit right now: every lesson done, no pass yet.
  const upcoming = enrollments.filter(
    (row) => (row.progress_pct ?? 0) >= 100 && row.courses && !passedByCourse.has(row.courses.id)
  );

  const activity = [
    ...enrollments.map((row) => ({
      at: row.enrolled_at,
      label: `Enrolled in ${row.courses?.title ?? "a course"}`,
      href: row.courses ? `/learning/${row.courses.slug}` : "/learning",
      icon: GraduationCap,
    })),
    ...attempts.slice(0, 5).map((attempt) => ({
      at: attempt.submitted_at,
      label: `Scored ${Number(attempt.percentage).toFixed(0)}% in ${attempt.courses?.title ?? "an assessment"}`,
      href: attempt.courses ? `/learning/${attempt.courses.slug}#assessment` : "/learning",
      icon: ClipboardCheck,
    })),
    ...certificates.slice(0, 5).map((certificate) => ({
      at: certificate.issued_at,
      label: `Earned ${certificate.title}`,
      href: `/certificates/${certificate.code}`,
      icon: Award,
    })),
  ]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 6);

  return (
    <div className="space-y-5 sm:space-y-6">
      <AccountHeader
        eyebrow="Your work"
        title="My learning"
        description="Every number here is calculated from your own enrolment, lesson and assessment records."
        actions={
          <Button asChild size="sm" className="w-full sm:w-auto">
            <Link href="/learning">Browse courses</Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        <AccountStat label="Enrolled" value={formatNumber(enrollments.length)} icon={GraduationCap} />
        <AccountStat label="In progress" value={formatNumber(inProgress)} icon={PlayCircle} />
        <AccountStat label="Completed" value={formatNumber(completed)} icon={CheckCircle2} />
        <AccountStat
          label="Certificates"
          value={formatNumber(certificates.filter((certificate) => certificate.status === "active").length)}
          icon={Award}
        />
      </div>

      {enrollments.length === 0 && certificates.length === 0 && latestAttempts.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No course enrolments yet"
          description="Start a structured course in Python, SQL, statistics or machine learning. Progress is tracked lesson by lesson and a verified certificate follows a passing final assessment."
          action={
            <Button asChild>
              <Link href="/learning">Open learning centre</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <TrendingUp className="h-4 w-4 text-emerald-600" />
                Overall learning progress
              </p>
              <span className="text-sm font-semibold text-emerald-700">{averageProgress}%</span>
            </div>
            <Progress value={averageProgress} className="mt-2" />
            <p className="mt-1.5 text-xs text-slate-500">
              Average completion across {enrollments.length} course{enrollments.length === 1 ? "" : "s"} ·{" "}
              {lessonsCompleted} lesson{lessonsCompleted === 1 ? "" : "s"} completed recently
            </p>
          </div>

          <AccountPanel
            title="Your courses"
            description={
              inProgress > 0
                ? `${inProgress} in progress · resume the exact lesson you left.`
                : "Every course you are enrolled in, with lesson by lesson progress."
            }
            icon={<BookOpen className="h-4 w-4 text-emerald-600" />}
            bodyClassName="p-2 sm:p-3"
          >
            <ul className="space-y-1">
              {enrollments.map((enrollment) => (
                <li key={enrollment.id}>
                  <div className="rounded-lg px-3 py-3 transition-colors hover:bg-slate-50">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <Link
                          href={`/learning/${enrollment.courses?.slug ?? ""}`}
                          className="truncate text-sm font-semibold text-slate-900 hover:text-emerald-700"
                        >
                          {enrollment.courses?.title ?? "Course"}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          {enrollment.courses?.level ? (
                            <Badge variant="muted">
                              {enrollment.courses.level.charAt(0).toUpperCase() +
                                enrollment.courses.level.slice(1)}
                            </Badge>
                          ) : null}
                          {enrollment.completed_at ? (
                            <span className="font-medium text-emerald-700">
                              Completed {formatDate(enrollment.completed_at)}
                            </span>
                          ) : enrollment.last_accessed_at ? (
                            <span>Last studied {formatRelative(enrollment.last_accessed_at)}</span>
                          ) : (
                            <span>Enrolled {formatDate(enrollment.enrolled_at)}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="text-sm font-semibold text-emerald-700">
                          {enrollment.progress_pct}%
                        </span>
                        {enrollment.completed_at ? (
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/learning/${enrollment.courses?.slug ?? ""}#assessment`}>
                              Assessment
                            </Link>
                          </Button>
                        ) : (
                          <Button asChild size="sm">
                            <Link
                              href={
                                enrollment.last_lesson_id
                                  ? `/learning/${enrollment.courses?.slug ?? ""}/lessons/${enrollment.last_lesson_id}`
                                  : `/learning/${enrollment.courses?.slug ?? ""}#curriculum`
                              }
                            >
                              Resume
                            </Link>
                          </Button>
                        )}
                      </div>
                    </div>
                    <Progress value={enrollment.progress_pct} className="mt-2.5" />
                  </div>
                </li>
              ))}
            </ul>
          </AccountPanel>

          {upcoming.length > 0 ? (
            <AccountPanel
              title="Upcoming assessments"
              description="Courses with every lesson finished. The graded assessment is unlocked."
              icon={<ClipboardCheck className="h-4 w-4 text-emerald-600" />}
            >
              <ul className="space-y-2">
                {upcoming.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-col gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="text-sm font-medium text-emerald-900">
                      {row.courses?.title ?? "Course"}
                    </span>
                    <Button asChild size="sm">
                      <Link href={`/learning/${row.courses?.slug ?? ""}#assessment`}>
                        Sit the assessment
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            </AccountPanel>
          ) : null}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <AccountPanel
              title="Recently accessed lessons"
              description="Your resume points, newest first."
              icon={<Clock className="h-4 w-4 text-emerald-600" />}
            >
              {recentLessons.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  No lessons opened yet.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {recentLessons.map((row) => {
                    const course = row.lessons?.modules?.courses;
                    return (
                      <li key={row.lesson_id}>
                        <Link
                          href={`/learning/${course?.slug}/lessons/${row.lesson_id}`}
                          className="flex items-center justify-between gap-3 px-1 py-2.5 transition-colors hover:bg-slate-50"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-slate-800">
                              {row.lessons?.title ?? "Lesson"}
                            </span>
                            <span className="block truncate text-xs text-slate-500">
                              {course?.title ?? "Course"} · {formatRelative(row.last_accessed_at)}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            {row.completed_at ? (
                              <Badge variant="default">Done</Badge>
                            ) : (
                              <Badge variant="muted">In progress</Badge>
                            )}
                            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </AccountPanel>

            <AccountPanel
              title="Assessment results"
              description="Most recent graded attempt per course."
              icon={<ClipboardCheck className="h-4 w-4 text-emerald-600" />}
            >
              {latestAttempts.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  Finish a course to unlock its final assessment.
                </p>
              ) : (
                <ul className="space-y-1">
                  {latestAttempts.map((attempt) => (
                    <li key={attempt.id}>
                      <Link
                        href={`/learning/${attempt.courses?.slug ?? ""}#assessment`}
                        className="group flex flex-col gap-2 rounded-lg px-3 py-2.5 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900 group-hover:text-emerald-700">
                            {attempt.courses?.title ?? "Course assessment"}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500">
                            {Number(attempt.score)} of {Number(attempt.total_points)} points ·{" "}
                            {formatDate(attempt.submitted_at)}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          {attempt.passed ? (
                            <Badge variant="default">Passed</Badge>
                          ) : (
                            <Badge variant="warning">Not passed</Badge>
                          )}
                          <span className="text-sm font-semibold text-slate-900">
                            {Number(attempt.percentage).toFixed(0)}%
                          </span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </AccountPanel>
          </div>

          <AccountPanel
            title="Certificates"
            description="Verifiable credentials earned on passing assessments."
            icon={<Award className="h-4 w-4 text-emerald-600" />}
          >
            {certificates.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                Certificates appear here automatically when you pass a course assessment.
              </p>
            ) : (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {certificates.map((certificate) => (
                  <li key={certificate.id}>
                    <Link
                      href={`/certificates/${certificate.code}`}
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
                        {certificate.status === "revoked" ? (
                          <span className="mt-1 block text-[11px] font-medium text-rose-700">Revoked</span>
                        ) : null}
                      </span>
                      <ExternalLink className="h-4 w-4 shrink-0 text-emerald-500" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </AccountPanel>

          {activity.length > 0 ? (
            <AccountPanel
              title="Learning activity"
              description="Recent milestones across the Learning Centre."
              icon={<TrendingUp className="h-4 w-4 text-emerald-600" />}
            >
              <ol className="space-y-2.5">
                {activity.map((item, index) => (
                  <li key={`${item.at}-${index}`} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50">
                      <item.icon className="h-3.5 w-3.5 text-emerald-600" />
                    </span>
                    <div className="min-w-0">
                      <Link href={item.href} className="text-sm text-slate-700 hover:text-emerald-700">
                        {item.label}
                      </Link>
                      <p className="text-[11px] text-slate-400">{formatRelative(item.at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </AccountPanel>
          ) : null}
        </>
      )}
    </div>
  );
}
