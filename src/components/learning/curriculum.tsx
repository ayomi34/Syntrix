"use client";

import * as React from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Circle,
  Code2,
  Download,
  ExternalLink,
  FileText,
  Lock,
  PlayCircle,
  Video,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Lesson, LessonType } from "@/lib/types";
import type { CurriculumModule } from "@/lib/learning";

const TYPE_ICON: Record<LessonType, typeof FileText> = {
  text: BookOpen,
  video: Video,
  embed: PlayCircle,
  pdf: FileText,
  dataset: Download,
  exercise: Code2,
  quiz: CheckCircle2,
  external: ExternalLink,
};

const TYPE_LABEL: Record<LessonType, string> = {
  text: "Reading",
  video: "Video",
  embed: "Embedded",
  pdf: "PDF",
  dataset: "Dataset",
  exercise: "Coding",
  quiz: "Quiz",
  external: "External",
};

/**
 * The course curriculum. Learners see completion ticks and resume links;
 * visitors see a locked list with an enrolment prompt. Instructors get an
 * "edit" affordance when `manageHref` is supplied.
 */
export function Curriculum({
  modules,
  courseSlug,
  completedLessonIds,
  enrolled,
  signedIn,
  lastLessonId,
  manageHref,
  defaultOpen = true,
}: {
  modules: CurriculumModule[];
  courseSlug: string;
  completedLessonIds: string[];
  enrolled: boolean;
  signedIn: boolean;
  lastLessonId?: string | null;
  manageHref?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = React.useState<Record<string, boolean>>(() =>
    Object.fromEntries(modules.map((module) => [module.id, defaultOpen]))
  );

  if (modules.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
        This course has no modules yet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {modules.map((module, moduleIndex) => {
        const lessons = module.lessons ?? [];
        const done = lessons.filter((lesson) => completedLessonIds.includes(lesson.id)).length;
        const isOpen = open[module.id] ?? true;

        return (
          <div key={module.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <button
              type="button"
              onClick={() => setOpen((prev) => ({ ...prev, [module.id]: !isOpen }))}
              aria-expanded={isOpen}
              className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-700">
                  Module {moduleIndex + 1}
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">{module.title}</p>
                {module.summary ? (
                  <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-slate-500">{module.summary}</p>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-xs text-slate-500">
                  {done}/{lessons.length}
                </span>
                <ChevronDown
                  className={cn("h-4 w-4 text-slate-400 transition-transform", isOpen && "rotate-180")}
                />
              </div>
            </button>

            {isOpen ? (
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {manageHref ? (
                  <li className="bg-slate-50/60 px-4 py-2">
                    <Link href={manageHref} className="text-xs font-medium text-emerald-700 hover:underline">
                      Manage this module in the instructor workspace
                    </Link>
                  </li>
                ) : null}
                {lessons.length === 0 ? (
                  <li className="px-4 py-4 text-xs text-slate-500">No lessons in this module yet.</li>
                ) : (
                  lessons.map((lesson) => {
                    const complete = completedLessonIds.includes(lesson.id);
                    const Icon = TYPE_ICON[lesson.lesson_type] ?? FileText;
                    const canOpen = enrolled || lesson.is_free_preview || Boolean(manageHref);

                    const content = (
                      <>
                        <span className="mt-0.5 shrink-0">
                          {complete ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Circle className="h-4 w-4 text-slate-300" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              "block truncate text-sm",
                              canOpen ? "text-slate-800" : "text-slate-500",
                              complete && "text-slate-500"
                            )}
                          >
                            {lesson.title}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <Icon className="h-3 w-3" />
                              {TYPE_LABEL[lesson.lesson_type] ?? "Lesson"}
                            </span>
                            <span>{lesson.duration_minutes} min</span>
                            {lesson.is_free_preview ? (
                              <span className="font-medium text-emerald-600">Preview</span>
                            ) : null}
                            {lastLessonId === lesson.id ? (
                              <span className="font-medium text-emerald-600">Resume here</span>
                            ) : null}
                          </span>
                        </span>
                        {canOpen ? null : <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />}
                      </>
                    );

                    return (
                      <li key={lesson.id}>
                        {canOpen ? (
                          <Link
                            href={
                              manageHref ?? `/learning/${courseSlug}/lessons/${lesson.id}`
                            }
                            className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-emerald-50/50"
                          >
                            {content}
                          </Link>
                        ) : (
                          <div className="flex items-start gap-3 px-4 py-3">
                            {content}
                          </div>
                        )}
                      </li>
                    );
                  })
                )}
              </ul>
            ) : null}
          </div>
        );
      })}

      {!signedIn ? (
        <p className="text-center text-xs text-slate-500">
          Free preview lessons open to everyone. Sign in and enrol to unlock the full course.
        </p>
      ) : null}
    </div>
  );
}
