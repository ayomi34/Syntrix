import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireInstructor } from "@/lib/auth";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { getCourseById, getCurriculum } from "@/lib/learning";
import { ExerciseManager } from "@/components/instructor/exercise-manager";
import type { CodingExercise } from "@/lib/types";

export const metadata: Metadata = { title: "Coding exercises" };

export const dynamic = "force-dynamic";

export default async function CourseExercisesPage({ params }: { params: { id: string } }) {
  const session = await requireInstructor();
  const supabase = createClient()!;
  const course = await getCourseById(supabase, params.id);
  if (!course) notFound();

  const isAdmin = ["admin", "super_admin"].includes(session.profile.role);
  if (course.instructor_id !== session.user.id && !isAdmin) notFound();

  const modules = await getCurriculum(supabase, course.id);
  const lessons = modules.flatMap((module) =>
    module.lessons
      .filter((lesson) => lesson.lesson_type === "exercise")
      .map((lesson) => ({ id: lesson.id, title: `${module.title} · ${lesson.title}` }))
  );

  // The reference solution and test assertions are hidden from the browser by
  // column privileges, so the author reads them through the service role after
  // the ownership check above.
  const admin = createAdminClient();
  const { data } = admin
    ? await admin
        .from("coding_exercises")
        .select("*")
        .eq("course_id", course.id)
        .order("created_at", { ascending: false })
    : { data: [] };

  const exercises = (data ?? []) as CodingExercise[];

  const submissionCounts = new Map<string, number>();
  if (admin && exercises.length > 0) {
    const { data: submissions } = await admin
      .from("coding_submissions")
      .select("exercise_id")
      .in(
        "exercise_id",
        exercises.map((exercise) => exercise.id)
      );
    for (const row of (submissions ?? []) as { exercise_id: string }[]) {
      submissionCounts.set(row.exercise_id, (submissionCounts.get(row.exercise_id) ?? 0) + 1);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <Link
          href={`/instructor/courses/${course.id}`}
          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-emerald-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to course
        </Link>
        <h2 className="mt-1 text-lg font-semibold text-slate-900">Coding exercises · {course.title}</h2>
        <p className="text-xs text-slate-500">
          Learner code runs only in the isolated Python service. Checks are evaluated there and every
          submission is stored in Supabase.
        </p>
      </div>

      <ExerciseManager
        courseId={course.id}
        exercises={exercises.map((exercise) => ({
          ...exercise,
          submission_count: submissionCounts.get(exercise.id) ?? 0,
        }))}
        lessons={lessons}
      />
    </div>
  );
}
