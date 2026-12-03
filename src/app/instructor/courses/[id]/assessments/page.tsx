import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireInstructor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCourseById } from "@/lib/learning";
import { AssessmentManager } from "@/components/instructor/assessment-manager";
import type { Quiz, QuizQuestionBank } from "@/lib/types";

export const metadata: Metadata = { title: "Course assessment" };

export const dynamic = "force-dynamic";

export default async function CourseAssessmentPage({ params }: { params: { id: string } }) {
  const session = await requireInstructor();
  const supabase = createClient()!;
  const course = await getCourseById(supabase, params.id);
  if (!course) notFound();

  const isAdmin = ["admin", "super_admin"].includes(session.profile.role);
  if (course.instructor_id !== session.user.id && !isAdmin) notFound();

  const { data: quizData } = await supabase
    .from("quizzes")
    .select("*")
    .eq("course_id", course.id)
    .maybeSingle();
  const quiz = (quizData as Quiz | null) ?? null;

  let questions: QuizQuestionBank[] = [];
  let attempts = 0;

  if (quiz) {
    const [{ data: questionData }, { count }] = await Promise.all([
      supabase
        .from("quiz_questions")
        .select("*")
        .eq("quiz_id", quiz.id)
        .order("position", { ascending: true }),
      supabase
        .from("quiz_attempts")
        .select("id", { count: "exact", head: true })
        .eq("quiz_id", quiz.id),
    ]);
    questions = (questionData ?? []) as QuizQuestionBank[];
    attempts = count ?? 0;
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
        <h2 className="mt-1 text-lg font-semibold text-slate-900">Assessment · {course.title}</h2>
        <p className="text-xs text-slate-500">
          Questions and answer keys are stored in Supabase with the key columns hidden from the
          browser. Grading happens in the database; passing issues the certificate.
        </p>
      </div>

      <AssessmentManager courseId={course.id} quiz={quiz} questions={questions} attempts={attempts} />
    </div>
  );
}
