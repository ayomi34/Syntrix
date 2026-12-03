"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  FileUp,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LESSON_TYPES } from "@/lib/constants";
import { validateCourseMaterialFile } from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { CurriculumModule } from "@/lib/learning";
import type { Lesson, LessonType } from "@/lib/types";

type LessonDraft = {
  id?: string;
  title: string;
  description: string;
  lessonType: LessonType;
  contentMd: string;
  videoUrl: string;
  externalUrl: string;
  durationMinutes: string;
  isFreePreview: boolean;
  filePath: string | null;
  fileName: string | null;
  fileSizeBytes: number | null;
};

const EMPTY_LESSON: LessonDraft = {
  title: "",
  description: "",
  lessonType: "text",
  contentMd: "",
  videoUrl: "",
  externalUrl: "",
  durationMinutes: "15",
  isFreePreview: false,
  filePath: null,
  fileName: null,
  fileSizeBytes: null,
};

const fieldClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500";

/**
 * Modules, lessons and learning materials for one course.
 *
 * Everything writes through the instructor API routes, which re-check course
 * ownership server-side; the UI is a convenience layer, not the gate.
 */
export function CurriculumManager({
  courseId,
  modules,
}: {
  courseId: string;
  modules: CurriculumModule[];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [uploadPct, setUploadPct] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [newModuleTitle, setNewModuleTitle] = React.useState("");
  const [editingModule, setEditingModule] = React.useState<string | null>(null);
  const [moduleDraft, setModuleDraft] = React.useState({ title: "", summary: "" });

  const [lessonDraft, setLessonDraft] = React.useState<LessonDraft | null>(null);
  const [lessonModuleId, setLessonModuleId] = React.useState<string | null>(null);

  async function call(
    key: string,
    input: RequestInfo,
    init: RequestInit,
    successMessage: string
  ): Promise<boolean> {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(input, init);
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "The change could not be saved.");
        return false;
      }
      setNotice(successMessage);
      router.refresh();
      return true;
    } catch {
      setError("The change could not be saved. Check your connection.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function addModule(event: React.FormEvent) {
    event.preventDefault();
    if (!newModuleTitle.trim()) return;
    const ok = await call(
      "add-module",
      "/api/instructor/modules",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ courseId, title: newModuleTitle }),
      },
      "Module added."
    );
    if (ok) setNewModuleTitle("");
  }

  async function saveModule(moduleId: string) {
    const ok = await call(
      `module-${moduleId}`,
      "/api/instructor/modules",
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: moduleId, ...moduleDraft }),
      },
      "Module updated."
    );
    if (ok) setEditingModule(null);
  }

  async function moveModule(module: CurriculumModule, direction: -1 | 1) {
    const sorted = [...modules].sort((a, b) => a.position - b.position);
    const index = sorted.findIndex((entry) => entry.id === module.id);
    const swapWith = sorted[index + direction];
    if (!swapWith) return;
    await call(
      `move-${module.id}`,
      "/api/instructor/modules",
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: module.id, position: swapWith.position, title: module.title, summary: module.summary ?? "" }),
      },
      "Module order updated."
    );
    await call(
      `move-${swapWith.id}`,
      "/api/instructor/modules",
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: swapWith.id,
          position: module.position,
          title: swapWith.title,
          summary: swapWith.summary ?? "",
        }),
      },
      "Module order updated."
    );
  }

  async function deleteModule(module: CurriculumModule) {
    const lessons = module.lessons?.length ?? 0;
    if (
      !window.confirm(
        `Delete "${module.title}"${lessons > 0 ? ` and its ${lessons} lesson${lessons === 1 ? "" : "s"}` : ""}? Learner progress for those lessons is removed.`
      )
    ) {
      return;
    }
    await call(
      `delete-${module.id}`,
      "/api/instructor/modules",
      {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: module.id }),
      },
      "Module deleted."
    );
  }

  function startLesson(moduleId: string, lesson?: Lesson) {
    setLessonModuleId(moduleId);
    setLessonDraft(
      lesson
        ? {
            id: lesson.id,
            title: lesson.title,
            description: lesson.description ?? "",
            lessonType: lesson.lesson_type,
            contentMd: lesson.content_md ?? "",
            videoUrl: lesson.video_url ?? "",
            externalUrl: lesson.external_url ?? "",
            durationMinutes: String(lesson.duration_minutes),
            isFreePreview: lesson.is_free_preview,
            filePath: lesson.file_path,
            fileName: lesson.file_name,
            fileSizeBytes: lesson.file_size_bytes,
          }
        : { ...EMPTY_LESSON }
    );
  }

  async function uploadMaterial(file: File) {
    const invalid = validateCourseMaterialFile(file);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy("upload");
    setUploadPct(0);
    setError(null);
    try {
      const body = new FormData();
      body.append("courseId", courseId);
      body.append("file", file);

      // XHR rather than fetch so the learner-facing limit is paired with real
      // byte-level upload progress on large datasets.
      const result = await new Promise<{
        ok?: boolean;
        message?: string;
        material?: { path: string; name: string; size: number };
      }>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open("POST", "/api/instructor/materials");
        request.upload.addEventListener("progress", (event) => {
          if (event.lengthComputable) {
            setUploadPct(Math.round((event.loaded / event.total) * 100));
          }
        });
        request.addEventListener("load", () => {
          try {
            resolve(JSON.parse(request.responseText || "{}"));
          } catch {
            reject(new Error("Unexpected response"));
          }
        });
        request.addEventListener("error", () => reject(new Error("Network error")));
        request.send(body);
      });

      if (!result.ok || !result.material) {
        setError(result.message ?? "Upload failed.");
        return;
      }
      const material = result.material;
      setLessonDraft((prev) =>
        prev
          ? {
              ...prev,
              filePath: material.path,
              fileName: material.name,
              fileSizeBytes: material.size,
            }
          : prev
      );
      setNotice("File uploaded and attached to this lesson.");
    } catch {
      setError("Upload failed. Check your connection.");
    } finally {
      setBusy(null);
      setUploadPct(null);
    }
  }

  async function saveLesson(event: React.FormEvent) {
    event.preventDefault();
    if (!lessonDraft || !lessonModuleId) return;

    const ok = await call(
      "save-lesson",
      "/api/instructor/lessons",
      {
        method: lessonDraft.id ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: lessonDraft.id,
          moduleId: lessonModuleId,
          title: lessonDraft.title,
          description: lessonDraft.description,
          lessonType: lessonDraft.lessonType,
          contentMd: lessonDraft.contentMd,
          videoUrl: lessonDraft.videoUrl,
          externalUrl: lessonDraft.externalUrl,
          durationMinutes: Number(lessonDraft.durationMinutes) || 0,
          isFreePreview: lessonDraft.isFreePreview,
          filePath: lessonDraft.filePath,
          fileName: lessonDraft.fileName,
          fileSizeBytes: lessonDraft.fileSizeBytes,
        }),
      },
      lessonDraft.id ? "Lesson updated." : "Lesson added."
    );
    if (ok) {
      setLessonDraft(null);
      setLessonModuleId(null);
    }
  }

  async function deleteLesson(lesson: Lesson) {
    if (!window.confirm(`Delete "${lesson.title}"? Learner progress for it is removed.`)) return;
    await call(
      `delete-lesson-${lesson.id}`,
      "/api/instructor/lessons",
      {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: lesson.id }),
      },
      "Lesson deleted."
    );
  }

  const needsFile = lessonDraft?.lessonType === "pdf" || lessonDraft?.lessonType === "dataset";

  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>
      ) : null}

      {modules.map((module, moduleIndex) => {
        const lessons = [...(module.lessons ?? [])].sort((a, b) => a.position - b.position);
        return (
          <section key={module.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <header className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
              {editingModule === module.id ? (
                <div className="flex-1 space-y-2">
                  <input
                    value={moduleDraft.title}
                    onChange={(event) => setModuleDraft((prev) => ({ ...prev, title: event.target.value }))}
                    className={fieldClass}
                    aria-label="Module title"
                  />
                  <input
                    value={moduleDraft.summary}
                    onChange={(event) => setModuleDraft((prev) => ({ ...prev, summary: event.target.value }))}
                    className={fieldClass}
                    placeholder="Short summary (optional)"
                    aria-label="Module summary"
                  />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => void saveModule(module.id)} disabled={busy !== null}>
                      {busy === `module-${module.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingModule(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-700">
                    Module {moduleIndex + 1}
                  </p>
                  <h3 className="text-sm font-semibold text-slate-900">{module.title}</h3>
                  {module.summary ? <p className="text-xs text-slate-500">{module.summary}</p> : null}
                  <p className="mt-0.5 text-[11px] text-slate-400">{lessons.length} lessons</p>
                </div>
              )}

              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Move module up"
                  disabled={moduleIndex === 0 || busy !== null}
                  onClick={() => void moveModule(module, -1)}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Move module down"
                  disabled={moduleIndex === modules.length - 1 || busy !== null}
                  onClick={() => void moveModule(module, 1)}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Edit module"
                  onClick={() => {
                    setEditingModule(module.id);
                    setModuleDraft({ title: module.title, summary: module.summary ?? "" });
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Delete module"
                  disabled={busy !== null}
                  onClick={() => void deleteModule(module)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                </Button>
              </div>
            </header>

            <ul className="divide-y divide-slate-100">
              {lessons.length === 0 ? (
                <li className="px-4 py-3 text-xs text-slate-500">No lessons yet.</li>
              ) : (
                lessons.map((lesson) => (
                  <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-slate-800">
                        {lesson.title}
                        {lesson.is_free_preview ? (
                          <Badge variant="muted" className="ml-2">
                            Preview
                          </Badge>
                        ) : null}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {LESSON_TYPES.find((type) => type.key === lesson.lesson_type)?.label ?? lesson.lesson_type}
                        {" · "}
                        {lesson.duration_minutes} min
                        {lesson.file_name ? ` · ${lesson.file_name}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" onClick={() => startLesson(module.id, lesson)}>
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Delete lesson"
                        disabled={busy !== null}
                        onClick={() => void deleteLesson(lesson)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    </div>
                  </li>
                ))
              )}
            </ul>

            <div className="border-t border-slate-100 px-4 py-2">
              <Button size="sm" variant="ghost" onClick={() => startLesson(module.id)}>
                <Plus className="h-3.5 w-3.5" />
                Add lesson
              </Button>
            </div>
          </section>
        );
      })}

      <form onSubmit={addModule} className="rounded-xl border border-dashed border-slate-300 bg-white p-4">
        <label htmlFor="new-module" className="text-xs font-medium text-slate-600">
          Add a module
        </label>
        <div className="mt-1 flex flex-col gap-2 sm:flex-row">
          <input
            id="new-module"
            value={newModuleTitle}
            onChange={(event) => setNewModuleTitle(event.target.value)}
            placeholder="e.g. Cleaning messy survey data"
            className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
          />
          <Button type="submit" disabled={busy !== null || !newModuleTitle.trim()}>
            {busy === "add-module" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Add module
          </Button>
        </div>
      </form>

      {/* Lesson editor */}
      {lessonDraft ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-3 sm:p-6">
          <form
            onSubmit={saveLesson}
            className="my-4 w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-4 shadow-xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">
                {lessonDraft.id ? "Edit lesson" : "New lesson"}
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setLessonDraft(null);
                  setLessonModuleId(null);
                }}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="lesson-title" className="text-xs font-medium text-slate-600">
                  Title
                </label>
                <input
                  id="lesson-title"
                  required
                  value={lessonDraft.title}
                  onChange={(event) => setLessonDraft({ ...lessonDraft, title: event.target.value })}
                  className={fieldClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="lesson-description" className="text-xs font-medium text-slate-600">
                  Short description
                </label>
                <input
                  id="lesson-description"
                  value={lessonDraft.description}
                  onChange={(event) => setLessonDraft({ ...lessonDraft, description: event.target.value })}
                  className={fieldClass}
                />
              </div>

              <div>
                <label htmlFor="lesson-type" className="text-xs font-medium text-slate-600">
                  Lesson type
                </label>
                <select
                  id="lesson-type"
                  value={lessonDraft.lessonType}
                  onChange={(event) =>
                    setLessonDraft({ ...lessonDraft, lessonType: event.target.value as LessonType })
                  }
                  className={fieldClass}
                >
                  {LESSON_TYPES.map((type) => (
                    <option key={type.key} value={type.key}>
                      {type.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-400">
                  {LESSON_TYPES.find((type) => type.key === lessonDraft.lessonType)?.hint}
                </p>
              </div>

              <div>
                <label htmlFor="lesson-duration" className="text-xs font-medium text-slate-600">
                  Duration (minutes)
                </label>
                <input
                  id="lesson-duration"
                  type="number"
                  min={0}
                  value={lessonDraft.durationMinutes}
                  onChange={(event) => setLessonDraft({ ...lessonDraft, durationMinutes: event.target.value })}
                  className={fieldClass}
                />
              </div>

              {lessonDraft.lessonType === "video" ? (
                <div className="sm:col-span-2">
                  <label htmlFor="lesson-video" className="text-xs font-medium text-slate-600">
                    Video URL (YouTube, Vimeo or MP4)
                  </label>
                  <input
                    id="lesson-video"
                    value={lessonDraft.videoUrl}
                    onChange={(event) => setLessonDraft({ ...lessonDraft, videoUrl: event.target.value })}
                    className={fieldClass}
                    placeholder="https://www.youtube.com/watch?v=…"
                  />
                </div>
              ) : null}

              {lessonDraft.lessonType === "embed" || lessonDraft.lessonType === "external" ? (
                <div className="sm:col-span-2">
                  <label htmlFor="lesson-external" className="text-xs font-medium text-slate-600">
                    Resource URL
                  </label>
                  <input
                    id="lesson-external"
                    value={lessonDraft.externalUrl}
                    onChange={(event) => setLessonDraft({ ...lessonDraft, externalUrl: event.target.value })}
                    className={fieldClass}
                    placeholder="https://…"
                  />
                </div>
              ) : null}

              {needsFile ? (
                <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-medium text-slate-600">
                    {lessonDraft.lessonType === "pdf" ? "PDF file" : "Dataset file"}
                  </p>
                  {lessonDraft.fileName ? (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-700">
                      <Paperclip className="h-3.5 w-3.5" />
                      {lessonDraft.fileName}
                      <button
                        type="button"
                        className="ml-1 text-rose-600 hover:underline"
                        onClick={() =>
                          setLessonDraft({ ...lessonDraft, filePath: null, fileName: null, fileSizeBytes: null })
                        }
                      >
                        remove
                      </button>
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">
                      PDF, CSV, JSON, XLSX, ZIP, MP4, images or documents up to 100 MB.
                    </p>
                  )}
                  <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    {busy === "upload" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileUp className="h-3.5 w-3.5" />
                    )}
                    {uploadPct === null ? "Upload file" : `Uploading ${uploadPct}%`}
                    <input
                      type="file"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void uploadMaterial(file);
                      }}
                    />
                  </label>
                </div>
              ) : null}

              <div className="sm:col-span-2">
                <label htmlFor="lesson-content" className="text-xs font-medium text-slate-600">
                  {lessonDraft.lessonType === "exercise" || lessonDraft.lessonType === "quiz"
                    ? "Instructions (markdown)"
                    : "Lesson content (markdown)"}
                </label>
                <textarea
                  id="lesson-content"
                  rows={8}
                  value={lessonDraft.contentMd}
                  onChange={(event) => setLessonDraft({ ...lessonDraft, contentMd: event.target.value })}
                  className={cn(fieldClass, "font-mono text-[13px]")}
                  placeholder={"## What you will learn\n\nExplain the concept, then show a worked example."}
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={lessonDraft.isFreePreview}
                  onChange={(event) => setLessonDraft({ ...lessonDraft, isFreePreview: event.target.checked })}
                  className="h-4 w-4 accent-emerald-600"
                />
                Free preview — visible without enrolling
              </label>
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <Button type="submit" disabled={busy !== null}>
                {busy === "save-lesson" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {lessonDraft.id ? "Save lesson" : "Create lesson"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setLessonDraft(null);
                  setLessonModuleId(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
