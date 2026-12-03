import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, Layers } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { ConfigNotice } from "@/components/shared/config-notice";
import { CourseContent } from "@/components/learning/course-content";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import type { Course, Lesson, Module, Quiz } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const supabase = createClient();
  if (!supabase) return { title: "Course" };
  const { data } = await supabase
    .from("courses")
    .select("title, description")
    .eq("slug", params.slug)
    .single();
  return data
    ? { title: data.title, description: data.description.slice(0, 160) }
    : { title: "Course" };
}

export default async function CoursePage({
  params,
}: {
  params: { slug: string };
}) {
  const supabase = createClient();
  const session = await getSessionContext();

  if (!supabase) {
    return (
      <Container className="py-12">
        <ConfigNotice service="Supabase database" />
      </Container>
    );
  }

  const { data: courseData } = await supabase
    .from("courses")
    .select("*")
    .eq("slug", params.slug)
    .single();
  const course = courseData as Course | null;
  if (!course) notFound();

  const { data: moduleData } = await supabase
    .from("modules")
    .select("*, lessons(*)")
    .eq("course_id", course.id)
    .order("position", { ascending: true });

  const modules = ((moduleData ?? []) as unknown as (Module & { lessons: Lesson[] })[]).map(
    (module) => ({
      ...module,
      lessons: (module.lessons ?? []).sort((a, b) => a.position - b.position),
    })
  );

  let completedLessons: string[] = [];
  let enrolled = false;
  let progressPct = 0;
  let certificateCode: string | null = null;
  let attemptsUsed = 0;

  // The assessment metadata is public so the course page can describe the
  // assessment before anyone enrols. The questions themselves are served by
  // `quiz_questions_for_course`, which only opens once every lesson is done.
  const { data: quizData } = await supabase
    .from("quizzes")
    .select("*")
    .eq("course_id", course.id)
    .eq("is_published", true)
    .maybeSingle();
  const quiz = (quizData as Quiz | null) ?? null;

  if (session) {
    const [{ data: progressData }, { data: enrollmentData }, { data: certData }, { count: attemptCount }] =
      await Promise.all([
        supabase
          .from("lesson_progress")
          .select("lesson_id")
          .eq("profile_id", session.profile.id),
        supabase
          .from("enrollments")
          .select("progress_pct")
          .eq("profile_id", session.profile.id)
          .eq("course_id", course.id)
          .maybeSingle(),
        supabase
          .from("certificates")
          .select("code")
          .eq("profile_id", session.profile.id)
          .eq("course_id", course.id)
          .maybeSingle(),
        quiz
          ? supabase
              .from("quiz_attempts")
              .select("id", { count: "exact", head: true })
              .eq("profile_id", session.profile.id)
              .eq("course_id", course.id)
          : Promise.resolve({ count: 0 } as { count: number }),
      ]);
    completedLessons = (progressData ?? []).map((row) => row.lesson_id);
    enrolled = Boolean(enrollmentData);
    progressPct = enrollmentData?.progress_pct ?? 0;
    certificateCode = certData?.code ?? null;
    attemptsUsed = attemptCount ?? 0;
  }

  const totalLessons = modules.reduce((acc, module) => acc + module.lessons.length, 0);

  return (
    <>
      <div className="page-header">
        <Container className="py-10">
          <nav className="mb-4 text-sm text-slate-500" aria-label="Breadcrumb">
            <Link href="/learning" className="hover:text-emerald-700">
              Learning centre
            </Link>{" "}
            / {course.category}
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="muted">{course.category}</Badge>
            <Badge variant={course.level === "advanced" ? "warning" : "default"}>
              {course.level.charAt(0).toUpperCase() + course.level.slice(1)}
            </Badge>
          </div>
          <h1 className="mt-3 max-w-3xl text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
            {course.title}
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-7 text-slate-600">
            {course.description}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4" />
              {course.duration_hours} hours
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Layers className="h-4 w-4" />
              {modules.length} modules · {totalLessons} lessons
            </span>
            <span className="font-medium text-emerald-700">
              {quiz
                ? `Graded assessment · ${quiz.pass_pct}% to pass`
                : "Verifiable certificate on completion"}
            </span>
          </div>
        </Container>
      </div>

      <Container className="py-10">
          <CourseContent
            courseId={course.id}
            courseTitle={course.title}
            modules={modules}
            signedIn={Boolean(session)}
            enrolled={enrolled}
            completedLessons={completedLessons}
            initialProgress={progressPct}
            certificateCode={certificateCode}
            quiz={quiz}
            attemptsUsed={attemptsUsed}
          />
      </Container>
    </>
  );
}
