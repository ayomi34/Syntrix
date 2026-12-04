"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Code2, Loader2, Plus, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { CodingExercise } from "@/lib/types";

const fieldClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500";

type Draft = {
  id?: string;
  title: string;
  promptMd: string;
  starterCode: string;
  solutionCode: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  points: string;
  isPublished: boolean;
  lessonId: string;
  tests: { name: string; code: string }[];
};

const EMPTY: Draft = {
  title: "",
  promptMd: "",
  starterCode: "def solve():\n    pass\n",
  solutionCode: "",
  difficulty: "beginner",
  points: "10",
  isPublished: true,
  lessonId: "",
  tests: [{ name: "Check 1", code: "" }],
};

export function ExerciseManager({
  courseId,
  exercises,
  lessons,
}: {
  courseId: string;
  exercises: (CodingExercise & { submission_count?: number })[];
  lessons: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/instructor/exercises", {
        method: draft.id ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: draft.id,
          courseId,
          lessonId: draft.lessonId || null,
          title: draft.title,
          promptMd: draft.promptMd,
          starterCode: draft.starterCode,
          solutionCode: draft.solutionCode,
          difficulty: draft.difficulty,
          points: Number(draft.points) || 1,
          isPublished: draft.isPublished,
          tests: draft.tests.filter((test) => test.code.trim()),
        }),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "The exercise could not be saved.");
        return;
      }
      setNotice(draft.id ? "Exercise updated." : "Exercise created.");
      setDraft(null);
      router.refresh();
    } catch {
      setError("The exercise could not be saved. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(exercise: CodingExercise) {
    if (!window.confirm(`Delete "${exercise.title}"? Learner submissions for it are removed.`)) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/instructor/exercises", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: exercise.id, courseId }),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "The exercise could not be deleted.");
        return;
      }
      setNotice("Exercise deleted.");
      router.refresh();
    } catch {
      setError("The exercise could not be deleted.");
    } finally {
      setBusy(false);
    }
  }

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

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Code2 className="h-4 w-4 text-emerald-600" />
            Python exercises
          </h2>
          <Button size="sm" onClick={() => setDraft({ ...EMPTY, tests: [{ name: "Check 1", code: "" }] })}>
            <Plus className="h-3.5 w-3.5" />
            New exercise
          </Button>
        </div>

        {exercises.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
            No exercises yet. Create one, attach it to a lesson of type “Coding exercise”, and
            learners run it in the sandbox with automatic checks.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {exercises.map((exercise) => (
              <li key={exercise.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{exercise.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <Badge variant={exercise.is_published ? "default" : "warning"}>
                      {exercise.is_published ? "Published" : "Draft"}
                    </Badge>
                    <span className="capitalize">{exercise.difficulty}</span>
                    <span>· {exercise.points} pts</span>
                    <span>· {(exercise.test_cases ?? []).length} checks</span>
                    {typeof exercise.submission_count === "number" ? (
                      <span>· {exercise.submission_count} submissions</span>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setDraft({
                        id: exercise.id,
                        title: exercise.title,
                        promptMd: exercise.instructions,
                        starterCode: exercise.starter_code ?? "",
                        solutionCode: exercise.solution_code ?? "",
                        difficulty: exercise.difficulty,
                        points: String(exercise.points),
                        isPublished: exercise.is_published,
                        lessonId: exercise.lesson_id ?? "",
                        tests:
                          (exercise.test_cases ?? []).length > 0
                            ? (exercise.test_cases as { name: string; code: string }[])
                            : [{ name: "Check 1", code: "" }],
                      })
                    }
                  >
                    Edit
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => void remove(exercise)}>
                    <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {draft ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-3 sm:p-6">
          <form
            onSubmit={save}
            className="my-4 w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-4 shadow-xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">
                {draft.id ? "Edit exercise" : "New exercise"}
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setDraft(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="ex-title" className="text-xs font-medium text-slate-600">
                  Title
                </label>
                <input
                  id="ex-title"
                  required
                  value={draft.title}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                  className={fieldClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="ex-prompt" className="text-xs font-medium text-slate-600">
                  Task description
                </label>
                <textarea
                  id="ex-prompt"
                  required
                  rows={4}
                  value={draft.promptMd}
                  onChange={(event) => setDraft({ ...draft, promptMd: event.target.value })}
                  className={fieldClass}
                  placeholder="Write a function `mean(values)` that returns the arithmetic mean of a list of numbers. Do not use statistics.mean."
                />
              </div>

              <div>
                <label htmlFor="ex-lesson" className="text-xs font-medium text-slate-600">
                  Attach to lesson (optional)
                </label>
                <select
                  id="ex-lesson"
                  value={draft.lessonId}
                  onChange={(event) => setDraft({ ...draft, lessonId: event.target.value })}
                  className={fieldClass}
                >
                  <option value="">Not attached</option>
                  {lessons.map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>
                      {lesson.title}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-400">
                  Only exercises attached to a “Coding exercise” lesson appear in the course.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="ex-difficulty" className="text-xs font-medium text-slate-600">
                    Difficulty
                  </label>
                  <select
                    id="ex-difficulty"
                    value={draft.difficulty}
                    onChange={(event) =>
                      setDraft({ ...draft, difficulty: event.target.value as Draft["difficulty"] })
                    }
                    className={fieldClass}
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ex-points" className="text-xs font-medium text-slate-600">
                    Points
                  </label>
                  <input
                    id="ex-points"
                    type="number"
                    min={1}
                    max={100}
                    value={draft.points}
                    onChange={(event) => setDraft({ ...draft, points: event.target.value })}
                    className={fieldClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ex-starter" className="text-xs font-medium text-slate-600">
                  Starter code
                </label>
                <textarea
                  id="ex-starter"
                  rows={5}
                  value={draft.starterCode}
                  onChange={(event) => setDraft({ ...draft, starterCode: event.target.value })}
                  className={`${fieldClass} font-mono text-[13px]`}
                />
              </div>

              <div>
                <label htmlFor="ex-solution" className="text-xs font-medium text-slate-600">
                  Reference solution (instructors only)
                </label>
                <textarea
                  id="ex-solution"
                  rows={5}
                  value={draft.solutionCode}
                  onChange={(event) => setDraft({ ...draft, solutionCode: event.target.value })}
                  className={`${fieldClass} font-mono text-[13px]`}
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Never sent to the browser of a learner and hidden at the database column level.
                </p>
              </div>

              <div className="sm:col-span-2">
                <span className="text-xs font-medium text-slate-600">
                  Automated checks. Each is a Python expression that must be truthy.
                </span>
                <div className="mt-1 space-y-2">
                  {draft.tests.map((test, index) => (
                    <div key={index} className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                      <div className="flex items-center gap-2">
                        <input
                          value={test.name}
                          onChange={(event) => {
                            const next = [...draft.tests];
                            next[index] = { ...next[index], name: event.target.value };
                            setDraft({ ...draft, tests: next });
                          }}
                          placeholder="Check name"
                          aria-label={`Check ${index + 1} name`}
                          className="h-8 w-40 rounded border border-slate-300 px-2 text-xs"
                        />
                        <input
                          value={test.code}
                          onChange={(event) => {
                            const next = [...draft.tests];
                            next[index] = { ...next[index], code: event.target.value };
                            setDraft({ ...draft, tests: next });
                          }}
                          placeholder="mean([2, 4, 6]) == 4"
                          aria-label={`Check ${index + 1} expression`}
                          className="h-8 flex-1 rounded border border-slate-300 px-2 font-mono text-xs"
                        />
                        <button
                          type="button"
                          aria-label="Remove check"
                          onClick={() => setDraft({ ...draft, tests: draft.tests.filter((_, i) => i !== index) })}
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, tests: [...draft.tests, { name: `Check ${draft.tests.length + 1}`, code: "" }] })}
                  className="mt-2 text-xs font-medium text-emerald-700 hover:underline"
                >
                  + Add check
                </button>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={draft.isPublished}
                  onChange={(event) => setDraft({ ...draft, isPublished: event.target.checked })}
                  className="h-4 w-4 accent-emerald-600"
                />
                Publish this exercise to learners
              </label>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {draft.id ? "Save exercise" : "Create exercise"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
                Cancel
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
