"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, CheckCircle2, ClipboardCheck, Loader2, Lock, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Markdown } from "@/components/shared/markdown";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { Lesson, Module, Quiz } from "@/lib/types";
import { CourseQuiz } from "@/components/learning/course-quiz";

type ModuleWithLessons = Module & { lessons: Lesson[] };

export function CourseContent({
  courseId,
  courseTitle,
  modules,
  signedIn,
  enrolled,
  completedLessons,
  initialProgress,
  certificateCode,
  quiz,
  attemptsUsed: initialAttemptsUsed,
}: {
  courseId: string;
  courseTitle: string;
  modules: ModuleWithLessons[];
  signedIn: boolean;
  enrolled: boolean;
  completedLessons: string[];
  initialProgress: number;
  certificateCode: string | null;
  quiz: Quiz | null;
  attemptsUsed: number;
}) {
  const router = useRouter();
  const totalLessons = modules.reduce((acc, module) => acc + module.lessons.length, 0);
  const [completed, setCompleted] = React.useState<string[]>(completedLessons);
  const [isEnrolled, setIsEnrolled] = React.useState(enrolled);
  const [progress, setProgress] = React.useState(initialProgress);
  const [certCode, setCertCode] = React.useState<string | null>(certificateCode);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  function recomputeProgress(nextCompleted: string[]) {
    return totalLessons === 0
      ? 0
      : Math.round((nextCompleted.length / totalLessons) * 100);
  }

  async function enroll() {
    if (!signedIn) {
      router.push(`/login?next=/learning`);
      return;
    }
    setBusy("enroll");
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { error: insertError } = await supabase.from("enrollments").insert({
        profile_id: user.id,
        course_id: courseId,
        progress_pct: 0,
      });
      if (insertError && !insertError.message.includes("duplicate")) {
        setError(insertError.message);
        return;
      }
      setIsEnrolled(true);
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function toggleLesson(lessonId: string) {
    if (!signedIn) {
      router.push(`/login?next=/learning`);
      return;
    }
    if (!isEnrolled) {
      setError("Enrol in the course first to track your progress.");
      return;
    }
    setBusy(lessonId);
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const isDone = completed.includes(lessonId);
      let nextCompleted: string[];
      if (isDone) {
        await supabase
          .from("lesson_progress")
          .delete()
          .eq("profile_id", user.id)
          .eq("lesson_id", lessonId);
        nextCompleted = completed.filter((id) => id !== lessonId);
      } else {
        await supabase
          .from("lesson_progress")
          .insert({ profile_id: user.id, lesson_id: lessonId });
        nextCompleted = [...completed, lessonId];
      }
      setCompleted(nextCompleted);

      const nextProgress = recomputeProgress(nextCompleted);
      setProgress(nextProgress);
      await supabase
        .from("enrollments")
        .update({
          progress_pct: nextProgress,
          completed_at: nextProgress === 100 ? new Date().toISOString() : null,
        })
        .eq("profile_id", user.id)
        .eq("course_id", courseId);

      // The certificate is NOT created here. It is issued by the database
      // inside `submit_course_quiz`, and only after a graded attempt that
      // passes. The browser has no way to mint one.
      if (nextProgress === 100 && !certCode) {
        const { data: existing } = await supabase
          .from("certificates")
          .select("code")
          .eq("profile_id", user.id)
          .eq("course_id", courseId)
          .maybeSingle();
        if (existing) setCertCode(existing.code);
      }
    } catch {
      setError("Could not update your progress. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  const lessonsComplete = completed.length >= totalLessons && totalLessons > 0;

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_300px]">
      <div className="space-y-8">
        <div>
          <Accordion type="multiple" className="w-full">
            {modules.map((module) => (
              <AccordionItem key={module.id} value={module.id}>
                <AccordionTrigger>
                  <div>
                    <div className="text-left">
                      <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                        Module {module.position}
                      </span>
                      <div>{module.title}</div>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  {module.summary ? (
                    <p className="mb-4 text-sm text-slate-600">{module.summary}</p>
                  ) : null}
                  <div className="space-y-4">
                    {module.lessons.map((lesson) => {
                      const done = completed.includes(lesson.id);
                      return (
                        <div
                          key={lesson.id}
                          className="rounded-xl border border-slate-200 bg-white shadow-card p-5"
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                                <PlayCircle
                                  className={`h-4 w-4 ${done ? "text-emerald-600" : "text-slate-400"}`}
                                />
                                {lesson.title}
                              </h3>
                              <div className="mt-1 text-xs text-slate-400">
                                {lesson.duration_minutes} minutes
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant={done ? "outline" : "secondary"}
                              onClick={() => toggleLesson(lesson.id)}
                              disabled={busy !== null}
                            >
                              {busy === lesson.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : done ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : null}
                              {done ? "Completed" : "Mark complete"}
                            </Button>
                          </div>
                          <Markdown content={lesson.content_md} className="md-body mt-4" />
                        </div>
                      );
                    })}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>

        <CourseQuiz
          courseId={courseId}
          quiz={quiz}
          signedIn={signedIn}
          enrolled={isEnrolled}
          completedLessons={completed.length}
          totalLessons={totalLessons}
          certificateCode={certCode}
          attemptsUsed={initialAttemptsUsed}
          onCertificateIssued={(code) => {
            setCertCode(code);
            router.refresh();
          }}
        />
      </div>

      <aside className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white shadow-card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Your progress</h2>
          <div className="mt-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">
                {completed.length}/{totalLessons} lessons
              </span>
              <span className="font-semibold text-emerald-700">{progress}%</span>
            </div>
            <Progress value={progress} className="mt-2" />
          </div>

          {quiz ? (
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                Final assessment
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                {lessonsComplete
                  ? `Unlocked. ${quiz.max_attempts} attempts, ${quiz.pass_pct}% to pass.`
                  : `Locked until you finish all ${totalLessons} lessons.`}
              </p>
              <a
                href="#assessment"
                className="mt-2 inline-block text-xs font-medium text-emerald-700 hover:text-emerald-800"
              >
                {lessonsComplete ? "Go to the assessment" : "See assessment details"}
              </a>
            </div>
          ) : null}

          <div className="mt-5 space-y-2">
            {!signedIn ? (
              <Button asChild className="w-full">
                <Link href="/login?next=/learning">Sign in to enrol</Link>
              </Button>
            ) : !isEnrolled ? (
              <Button onClick={enroll} disabled={busy !== null} className="w-full">
                {busy === "enroll" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                Enrol in this course
              </Button>
            ) : certCode ? (
              <Button asChild className="w-full">
                <Link href={`/certificates/${certCode}`}>
                  <Award className="h-4 w-4" />
                  View your certificate
                </Link>
              </Button>
            ) : (
              <p className="text-xs leading-5 text-slate-500">
                Finish every lesson, then pass the final assessment to earn your
                verifiable SYNTRIX certificate. Certificates are issued by the
                platform only after a passing, graded attempt — never by the
                browser.
              </p>
            )}
          </div>

          {error ? (
            <p className="mt-3 rounded-md border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              {error}
            </p>
          ) : null}
        </div>

        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
            <Award className="h-4 w-4" />
            About SYNTRIX certificates
          </h2>
          <p className="mt-2 text-xs leading-5 text-emerald-800">
            Every certificate carries a unique verification code and links to a
            public verification page. We never fabricate certificates: they are
            issued by the platform after a real, passing assessment.
          </p>
        </div>
      </aside>
    </div>
  );
}
