import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, ClipboardCheck, Code2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { requireInstructor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { countLessons, getCourseById, getCourseStats, getCurriculum } from "@/lib/learning";
import { CourseForm } from "@/components/instructor/course-form";
import { CurriculumManager } from "@/components/instructor/curriculum-manager";
import { DeleteCourseButton } from "@/components/instructor/delete-course-button";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Manage course" };

export const dynamic = "force-dynamic";

export default async function ManageCoursePage({ params }: { params: { id: string } }) {
  const session = await requireInstructor();
  const supabase = createClient()!;
  const course = await getCourseById(supabase, params.id);
  if (!course) notFound();

  const isAdmin = ["admin", "super_admin"].includes(session.profile.role);
  if (course.instructor_id !== session.user.id && !isAdmin) notFound();

  const [modules, stats] = await Promise.all([
    getCurriculum(supabase, course.id),
    getCourseStats(supabase, course.id),
  ]);
  const totalLessons = countLessons(modules);
  const completionRate = stats.activeStudents > 0 ? Math.round((stats.completions / stats.activeStudents) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-slate-900">{course.title}</h2>
          <p className="text-xs text-slate-500">
            /learning/{course.slug} · {modules.length} modules · {totalLessons} lessons
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href={`/learning/${course.slug}`}>
              Preview as learner <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href={`/instructor/courses/${course.id}/students`}>
              <Users className="h-3.5 w-3.5" /> Students
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href={`/instructor/courses/${course.id}/assessments`}>
              <ClipboardCheck className="h-3.5 w-3.5" /> Assessment
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href={`/instructor/courses/${course.id}/exercises`}>
              <Code2 className="h-3.5 w-3.5" /> Exercises
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Students</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">{formatNumber(stats.activeStudents)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Completed</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">{formatNumber(stats.completions)}</p>
          <Progress value={completionRate} className="mt-1.5" />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Attempts</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">{formatNumber(stats.attempts)}</p>
          <p className="text-[11px] text-slate-500">{stats.passes} passed</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Rating</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">
            {stats.reviewCount > 0 ? stats.averageRating.toFixed(1) : "None"}
          </p>
          <p className="text-[11px] text-slate-500">{stats.reviewCount} review{stats.reviewCount === 1 ? "" : "s"}</p>
        </div>
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-900">Curriculum</h2>
        <CurriculumManager courseId={course.id} modules={modules} />
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-900">Course settings</h2>
        <CourseForm course={course} />
      </section>

      <div className="border-t border-slate-200 pt-3">
        <DeleteCourseButton courseId={course.id} courseTitle={course.title} />
      </div>
    </div>
  );
}
