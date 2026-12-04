"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  PlayCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Markdown } from "@/components/shared/markdown";
import { CodePlayground } from "@/components/learning/code-playground";
import { cn } from "@/lib/utils";
import type { CodingExercise, Lesson } from "@/lib/types";

export type MaterialLink = { url: string | null; name: string | null };

function videoEmbed(url: string): { kind: "iframe" | "video"; src: string } | null {
  const youtube = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{6,})/);
  if (youtube) return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${youtube[1]}` };
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  if (vimeo) return { kind: "iframe", src: `https://player.vimeo.com/video/${vimeo[1]}` };
  if (/\.(mp4|webm|ogg)(\?|$)/i.test(url)) return { kind: "video", src: url };
  return { kind: "iframe", src: url };
}

export function LessonViewer({
  courseSlug,
  courseTitle,
  moduleTitle,
  lesson,
  completed,
  signedIn,
  enrolled,
  material,
  exercise,
  exerciseSolved = false,
  previous,
  next,
  certificateCode,
}: {
  courseSlug: string;
  courseTitle: string;
  moduleTitle: string;
  lesson: Lesson;
  completed: boolean;
  signedIn: boolean;
  enrolled: boolean;
  material: MaterialLink | null;
  exercise: CodingExercise | null;
  exerciseSolved?: boolean;
  previous: { id: string; title: string } | null;
  next: { id: string; title: string } | null;
  certificateCode: string | null;
}) {
  const router = useRouter();
  const [isComplete, setIsComplete] = React.useState(completed);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [progress, setProgress] = React.useState<number | null>(null);

  React.useEffect(() => {
    setIsComplete(completed);
  }, [completed]);

  // Record the resume point for enrolled learners (a real row update).
  React.useEffect(() => {
    if (!signedIn || !enrolled) return;
    void fetch("/api/learning/progress", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lessonId: lesson.id, touch: true }),
    });
  }, [enrolled, lesson.id, signedIn]);

  async function toggleComplete() {
    if (!signedIn) {
      router.push(`/login?next=/learning/${courseSlug}`);
      return;
    }
    if (!enrolled) {
      setError("Enrol in this course to track your progress.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/learning/progress", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lessonId: lesson.id, completed: !isComplete }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        message?: string;
        enrollment?: { progress_pct: number } | null;
      };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "Progress could not be saved.");
        return;
      }
      setIsComplete(!isComplete);
      if (data.enrollment) setProgress(data.enrollment.progress_pct);
      router.refresh();
    } catch {
      setError("Progress could not be saved. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <Link href="/learning" className="hover:text-emerald-700">
          Learning centre
        </Link>
        <span aria-hidden>/</span>
        <Link href={`/learning/${courseSlug}`} className="hover:text-emerald-700">
          {courseTitle}
        </Link>
        <span aria-hidden>/</span>
        <span className="text-slate-700">{moduleTitle}</span>
      </div>

      <header className="rounded-xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="muted">{moduleTitle}</Badge>
          <Badge variant="muted">
            {lesson.lesson_type.charAt(0).toUpperCase() + lesson.lesson_type.slice(1)}
          </Badge>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5" />
            {lesson.duration_minutes} min
          </span>
          {isComplete ? (
            <Badge variant="default">
              <CheckCircle2 className="mr-1 h-3 w-3" /> Completed
            </Badge>
          ) : null}
          {lesson.is_free_preview ? <Badge variant="warning">Free preview</Badge> : null}
        </div>
        <h1 className="mt-3 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
          {lesson.title}
        </h1>
        {lesson.description ? (
          <p className="mt-2 text-sm leading-6 text-slate-600">{lesson.description}</p>
        ) : null}
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <LessonBody
          lesson={lesson}
          material={material}
          exercise={exercise}
          exerciseSolved={exerciseSolved}
          signedIn={signedIn}
        />
      </section>

      {!signedIn || !enrolled ? (
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-emerald-900">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            {signedIn
              ? "Enrol in this course to keep your place and mark lessons complete."
              : "Sign in and enrol to save your progress across devices."}
          </p>
          <Button asChild size="sm">
            <Link href={`/learning/${courseSlug}`}>
              {signedIn ? "Enrol on the course page" : "Sign in to continue"}
            </Link>
          </Button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row">
          {previous ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/learning/${courseSlug}/lessons/${previous.id}`}>
                <ArrowLeft className="h-4 w-4" />
                Previous
              </Link>
            </Button>
          ) : null}
          {next ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/learning/${courseSlug}/lessons/${next.id}`}>
                Next lesson
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          ) : (
            <Button asChild variant="outline" size="sm">
              <Link href={`/learning/${courseSlug}#assessment`}>
                Go to the final assessment
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {progress !== null ? (
            <span className="text-xs font-medium text-emerald-700">{progress}% complete</span>
          ) : null}
          <Button
            size="sm"
            variant={isComplete ? "outline" : "default"}
            onClick={() => void toggleComplete()}
            disabled={busy}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isComplete ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Circle className="h-4 w-4" />
            )}
            {isComplete ? "Completed, mark as not done" : "Mark lesson complete"}
          </Button>
        </div>
      </div>

      {certificateCode ? (
        <p className="text-center text-sm text-slate-600">
          Course passed.{" "}
          <Link href={`/certificates/${certificateCode}`} className="font-medium text-emerald-700 hover:underline">
            View your certificate
          </Link>
          .
        </p>
      ) : null}
    </div>
  );
}

function LessonBody({
  lesson,
  material,
  exercise,
  exerciseSolved,
  signedIn,
}: {
  lesson: Lesson;
  material: MaterialLink | null;
  exercise: CodingExercise | null;
  exerciseSolved: boolean;
  signedIn: boolean;
}) {
  switch (lesson.lesson_type) {
    case "video": {
      if (!lesson.video_url) {
        return <p className="text-sm text-slate-500">This lesson has no video link yet.</p>;
      }
      const embed = videoEmbed(lesson.video_url);
      return (
        <div className="space-y-4">
          <div className="aspect-video w-full overflow-hidden rounded-lg bg-slate-900">
            {embed?.kind === "video" ? (
              <video controls src={embed.src} className="h-full w-full" />
            ) : (
              <iframe
                src={embed?.src}
                title={lesson.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full"
              />
            )}
          </div>
          {lesson.content_md ? <Markdown content={lesson.content_md} /> : null}
          <a
            href={lesson.video_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline"
          >
            Open the video in a new tab <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      );
    }

    case "embed":
      return (
        <div className="space-y-4">
          {lesson.external_url ? (
            <div className="aspect-video w-full overflow-hidden rounded-lg border border-slate-200">
              <iframe
                src={lesson.external_url}
                title={lesson.title}
                sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                className="h-full w-full"
              />
            </div>
          ) : null}
          {lesson.content_md ? <Markdown content={lesson.content_md} /> : null}
          {lesson.external_url ? (
            <a
              href={lesson.external_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline"
            >
              Open resource <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : null}
        </div>
      );

    case "pdf":
    case "dataset":
      return (
        <div className="space-y-4">
          {lesson.content_md ? <Markdown content={lesson.content_md} /> : null}
          {material?.url ? (
            <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <FileText className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {material.name ?? lesson.file_name ?? "Course material"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {lesson.lesson_type === "dataset" ? "Dataset download" : "PDF document"}
                    {lesson.file_size_bytes ? ` · ${(lesson.file_size_bytes / 1024 / 1024).toFixed(1)} MB` : ""}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                {lesson.lesson_type === "pdf" ? (
                  <Button asChild variant="outline" size="sm">
                    <a href={material.url} target="_blank" rel="noopener noreferrer">
                      Open
                    </a>
                  </Button>
                ) : null}
                <Button asChild size="sm">
                  <a href={material.url} download>
                    <Download className="h-4 w-4" />
                    Download
                  </a>
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
              This lesson has no file attached yet.
            </div>
          )}
        </div>
      );

    case "external":
      return (
        <div className="space-y-4">
          {lesson.content_md ? <Markdown content={lesson.content_md} /> : null}
          {lesson.external_url ? (
            <Button asChild>
              <a href={lesson.external_url} target="_blank" rel="noopener noreferrer">
                Open the resource
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
          ) : (
            <p className="text-sm text-slate-500">No external resource has been linked yet.</p>
          )}
        </div>
      );

    case "exercise":
      return exercise ? (
        <div className="space-y-3">
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            Need help? Ask the{" "}
            <a href="/ai-lab/python" className="font-medium underline">
              AI Lab Python assistant
            </a>{" "}
            to explain the approach, then run your code here.
          </p>
            <CodePlayground
            exerciseId={exercise.id}
            exerciseTitle={exercise.title}
            promptMd={exercise.instructions}
            starterCode={exercise.starter_code}
            tests={exercise.test_cases ?? []}
            signedIn={signedIn}
            initiallySolved={exerciseSolved}
          />
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
          The coding exercise for this lesson has not been published yet.
        </div>
      );

    case "quiz":
      return (
        <div className="space-y-4">
          {lesson.content_md ? <Markdown content={lesson.content_md} /> : null}
          <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <PlayCircle className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-medium text-emerald-900">Knowledge check</p>
              <p className="mt-1 text-xs leading-5 text-emerald-800">
                The graded assessment for this course appears on the course page and unlocks once
                every lesson is complete.
              </p>
            </div>
          </div>
        </div>
      );

    default:
      return lesson.content_md ? (
        <Markdown content={lesson.content_md} />
      ) : (
        <p className="text-sm text-slate-500">This lesson has no content yet.</p>
      );
  }
}
