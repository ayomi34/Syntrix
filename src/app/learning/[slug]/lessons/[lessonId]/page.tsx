import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { ConfigNotice } from "@/components/shared/config-notice";
import { LessonViewer } from "@/components/learning/lesson-viewer";
import { createClient } from "@/lib/supabase/server";
import { canTeach, getSessionContext } from "@/lib/auth";
import {
  EMPTY_LEARNER_STATE,
  findLesson,
  getActiveQuiz,
  getCourseBySlug,
  getCourseOutline,
  getCurriculum,
  getLearnerCourseState,
} from "@/lib/learning";
import type { CodingExercise, Lesson } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string; lessonId: string };
}): Promise<Metadata> {
  const supabase = createClient();
  if (!supabase) return { title: "Lesson" };
  const { data } = await supabase.from("lessons").select("title").eq("id", params.lessonId).maybeSingle();
  return { title: data?.title ?? "Lesson" };
}

export default async function LessonPage({
  params,
}: {
  params: { slug: string; lessonId: string };
}) {
  const supabase = createClient();
  if (!supabase) {
    return (
      <Container className="py-12">
        <ConfigNotice service="Supabase database" />
      </Container>
    );
  }

  const session = await getSessionContext();
  const course = await getCourseBySlug(supabase, params.slug);
  if (!course) notFound();

  const isOwner = Boolean(session && (course.instructor_id === session.user.id || canTeach(session.profile)));
  if (!course.is_published && !isOwner) notFound();

  const quiz = await getActiveQuiz(supabase, course.id);
  const learner = session
    ? await getLearnerCourseState(supabase, session.profile.id, course.id, quiz?.id ?? null)
    : EMPTY_LEARNER_STATE;
  const enrolled = learner.enrolled && learner.enrollmentStatus !== "withdrawn";
  const canReadFull = enrolled || isOwner;

  // Row-level security decides what comes back: the full lesson for enrolled
  // learners and instructors, only free-preview lessons for everyone else.
  const { data: lessonData } = await supabase
    .from("lessons")
    .select("*")
    .eq("id", params.lessonId)
    .maybeSingle();
  const lesson = (lessonData as Lesson | null) ?? null;

  if (!lesson) {
    // Either the lesson does not exist, or it is not a free preview and the
    // visitor is not enrolled — send them to the course page either way.
    redirect(`/learning/${course.slug}`);
  }

  const modules = canReadFull
    ? await getCurriculum(supabase, course.id)
    : await getCourseOutline(supabase, course.id);
  const found = findLesson(modules, lesson.id);

  // The module must belong to this course.
  const { data: owningModule } = await supabase
    .from("modules")
    .select("id, title, course_id, position")
    .eq("id", lesson.module_id)
    .maybeSingle();
  if (!owningModule || owningModule.course_id !== course.id) notFound();

  if (!canReadFull && !lesson.is_free_preview) {
    redirect(`/learning/${course.slug}`);
  }

  let material: { url: string | null; name: string | null } | null = null;
  if (lesson.file_path) {
    const { data: signed } = await supabase.storage
      .from("course-materials")
      .createSignedUrl(lesson.file_path, 60 * 30);
    material = { url: signed?.signedUrl ?? null, name: lesson.file_name };
  }

  let exercise: CodingExercise | null = null;
  let exerciseSolved = false;
  if (lesson.lesson_type === "exercise") {
    const { data } = await supabase
      .from("coding_exercises")
      .select(
        "id, course_id, lesson_id, title, instructions, starter_code, test_cases, difficulty, points, position, is_published, created_at, updated_at"
      )
      .eq("lesson_id", lesson.id)
      .eq("is_published", true)
      .order("position", { ascending: true })
      .limit(1)
      .maybeSingle();
    exercise = (data as CodingExercise | null) ?? null;

    if (exercise && session) {
      const { count } = await supabase
        .from("coding_submissions")
        .select("id", { count: "exact", head: true })
        .eq("exercise_id", exercise.id)
        .eq("profile_id", session.profile.id)
        .eq("passed", true);
      exerciseSolved = (count ?? 0) > 0;
    }
  }

  // Navigation follows the outline so it works for previews and enrolled
  // learners alike, and never links to a lesson the visitor cannot open.
  const orderedLessons = modules.flatMap((module) => module.lessons);
  const index = orderedLessons.findIndex((entry) => entry.id === lesson.id);
  const navigable = (entry: Lesson | undefined) =>
    entry && (canReadFull || entry.is_free_preview) ? { id: entry.id, title: entry.title } : null;
  const previous = index > 0 ? navigable(orderedLessons[index - 1]) : null;
  const next = index >= 0 && index < orderedLessons.length - 1 ? navigable(orderedLessons[index + 1]) : null;

  const lessonNumber = index >= 0 ? index + 1 : null;
  const totalLessons = orderedLessons.length;

  return (
    <Container className="py-6 sm:py-8">
      <LessonViewer
        courseSlug={course.slug}
        courseTitle={course.title}
        moduleTitle={found?.module.title ?? owningModule.title}
        lesson={lesson}
        completed={learner.completedLessonIds.includes(lesson.id)}
        signedIn={Boolean(session)}
        enrolled={enrolled}
        material={material}
        exercise={exercise}
        exerciseSolved={exerciseSolved}
        previous={previous}
        next={next}
        certificateCode={learner.certificate?.code ?? null}
      />

      {lessonNumber && totalLessons > 0 ? (
        <p className="mt-2 text-center text-xs text-slate-400">
          Lesson {lessonNumber} of {totalLessons}
        </p>
      ) : null}

      {!enrolled && lesson.is_free_preview && !isOwner ? (
        <div className="mt-5 flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-emerald-900">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            This is a free preview. Enrol to unlock every lesson, the assessment and your
            certificate.
          </p>
          <Button asChild size="sm">
            <Link href={`/learning/${course.slug}`}>Enrol in {course.title}</Link>
          </Button>
        </div>
      ) : null}
    </Container>
  );
}
