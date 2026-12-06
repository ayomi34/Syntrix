"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { QUESTION_TYPES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Quiz, QuizQuestionBank, QuestionType } from "@/lib/types";

const fieldClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500";

type QuestionDraft = {
  id?: string;
  prompt: string;
  questionType: QuestionType;
  options: string[];
  correctIndex: number;
  correctIndices: number[];
  expectedAnswer: string;
  explanation: string;
  points: string;
};

const EMPTY_QUESTION: QuestionDraft = {
  prompt: "",
  questionType: "single_choice",
  options: ["", "", "", ""],
  correctIndex: 0,
  correctIndices: [],
  expectedAnswer: "",
  explanation: "",
  points: "2",
};

export function AssessmentManager({
  courseId,
  quiz,
  questions,
  attempts,
}: {
  courseId: string;
  quiz: Quiz | null;
  questions: QuizQuestionBank[];
  attempts: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [settings, setSettings] = React.useState({
    title: quiz?.title ?? "",
    instructions: quiz?.instructions ?? "",
    passPct: String(quiz?.pass_pct ?? 70),
    maxAttempts: String(quiz?.max_attempts ?? 3),
    timeLimitMinutes: quiz?.time_limit_minutes ? String(quiz.time_limit_minutes) : "",
    isPublished: quiz?.is_published ?? false,
  });

  const [draft, setDraft] = React.useState<QuestionDraft | null>(null);

  async function call(key: string, url: string, init: RequestInit, message: string) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(url, init);
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "The change could not be saved.");
        return false;
      }
      setNotice(message);
      router.refresh();
      return true;
    } catch {
      setError("The change could not be saved. Check your connection.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function saveSettings(event: React.FormEvent) {
    event.preventDefault();
    await call(
      "settings",
      "/api/instructor/assessments",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          courseId,
          title: settings.title,
          instructions: settings.instructions,
          passPct: Number(settings.passPct),
          maxAttempts: Number(settings.maxAttempts),
          timeLimitMinutes: settings.timeLimitMinutes ? Number(settings.timeLimitMinutes) : null,
          isPublished: settings.isPublished,
        }),
      },
      quiz ? "Assessment settings saved." : "Assessment created."
    );
  }

  async function saveQuestion(event: React.FormEvent) {
    event.preventDefault();
    if (!draft || !quiz) return;

    const options =
      draft.questionType === "true_false"
        ? ["True", "False"]
        : draft.questionType === "short_answer"
          ? []
          : draft.options.map((option) => option.trim()).filter(Boolean);

    const ok = await call(
      "question",
      "/api/instructor/questions",
      {
        method: draft.id ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: draft.id,
          quizId: quiz.id,
          prompt: draft.prompt,
          questionType: draft.questionType,
          options,
          correctIndex: draft.correctIndex,
          correctIndices: draft.correctIndices,
          expectedAnswer: draft.expectedAnswer,
          explanation: draft.explanation,
          points: Number(draft.points) || 1,
        }),
      },
      draft.id ? "Question updated." : "Question added."
    );
    if (ok) setDraft(null);
  }

  async function deleteQuestion(question: QuizQuestionBank) {
    if (!quiz) return;
    if (!window.confirm("Delete this question from the assessment?")) return;
    await call(
      `question-${question.id}`,
      "/api/instructor/questions",
      {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: question.id, quizId: quiz.id }),
      },
      "Question deleted."
    );
  }

  const totalPoints = questions.reduce((sum, question) => sum + question.points, 0);

  return (
    <div className="space-y-5">
      {error ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>
      ) : null}

      <form onSubmit={saveSettings} className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Assessment settings</h2>
          <Badge variant={settings.isPublished ? "default" : "warning"}>
            {settings.isPublished ? "Published" : "Draft"}
          </Badge>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="quiz-title" className="text-xs font-medium text-slate-600">
              Title
            </label>
            <input
              id="quiz-title"
              required
              value={settings.title}
              onChange={(event) => setSettings({ ...settings, title: event.target.value })}
              className={fieldClass}
              placeholder="Final assessment: Foundations of Python"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="quiz-instructions" className="text-xs font-medium text-slate-600">
              Instructions shown to learners
            </label>
            <textarea
              id="quiz-instructions"
              rows={3}
              value={settings.instructions}
              onChange={(event) => setSettings({ ...settings, instructions: event.target.value })}
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="pass-pct" className="text-xs font-medium text-slate-600">
              Pass mark (%)
            </label>
            <input
              id="pass-pct"
              type="number"
              min={1}
              max={100}
              value={settings.passPct}
              onChange={(event) => setSettings({ ...settings, passPct: event.target.value })}
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="max-attempts" className="text-xs font-medium text-slate-600">
              Attempts allowed
            </label>
            <input
              id="max-attempts"
              type="number"
              min={1}
              max={20}
              value={settings.maxAttempts}
              onChange={(event) => setSettings({ ...settings, maxAttempts: event.target.value })}
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="time-limit" className="text-xs font-medium text-slate-600">
              Time limit (minutes, blank for none)
            </label>
            <input
              id="time-limit"
              type="number"
              min={0}
              value={settings.timeLimitMinutes}
              onChange={(event) => setSettings({ ...settings, timeLimitMinutes: event.target.value })}
              className={fieldClass}
            />
          </div>
          <label className="mt-5 flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={settings.isPublished}
              onChange={(event) => setSettings({ ...settings, isPublished: event.target.checked })}
              className="h-4 w-4 accent-emerald-600"
            />
            Publish. Learners can load questions once every lesson is complete
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy !== null}>
            {busy === "settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save settings
          </Button>
          <p className="text-xs text-slate-500">
            {questions.length} question{questions.length === 1 ? "" : "s"} · {totalPoints} points total
            {attempts > 0 ? ` · ${attempts} attempt${attempts === 1 ? "" : "s"} recorded` : ""}
          </p>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Questions</h2>
          <Button
            size="sm"
            onClick={() => setDraft({ ...EMPTY_QUESTION, options: ["", "", "", ""] })}
            disabled={!quiz || busy !== null}
          >
            <Plus className="h-3.5 w-3.5" />
            Add question
          </Button>
        </div>

        {!quiz ? (
          <p className="mt-3 rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
            Save the assessment settings first. Questions attach to the assessment record.
          </p>
        ) : questions.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
            No questions yet. Learners cannot sit the assessment until at least one question exists.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {questions.map((question, index) => (
              <li key={question.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      <span className="text-slate-400">{index + 1}.</span> {question.prompt}
                    </p>
                    <p className="mt-0.5 text-[11px] uppercase tracking-wide text-slate-400">
                      {QUESTION_TYPES.find((type) => type.key === question.question_type)?.label} ·{" "}
                      {question.points} pt
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Answer:{" "}
                      <span className="font-medium text-emerald-700">
                        {question.question_type === "short_answer"
                          ? question.expected_answer
                          : question.question_type === "multiple_choice"
                            ? question.correct_indices.map((i) => question.options[i]).join(" · ")
                            : question.options[question.correct_index]}
                      </span>
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setDraft({
                        id: question.id,
                        prompt: question.prompt,
                        questionType: question.question_type,
                        options: [...question.options, "", "", "", ""].slice(0, Math.max(4, question.options.length)),
                        correctIndex: question.correct_index < 0 ? 0 : question.correct_index,
                        correctIndices: question.correct_indices ?? [],
                        expectedAnswer: question.expected_answer ?? "",
                        explanation: question.explanation ?? "",
                        points: String(question.points),
                      });
                    }}
                  >
                    Edit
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
            onSubmit={saveQuestion}
            className="my-4 w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-4 shadow-xl sm:p-6"
          >
            <h3 className="text-base font-semibold text-slate-900">
              {draft.id ? "Edit question" : "New question"}
            </h3>

            <div className="mt-3 space-y-3">
              <div>
                <label htmlFor="q-prompt" className="text-xs font-medium text-slate-600">
                  Question
                </label>
                <textarea
                  id="q-prompt"
                  required
                  rows={2}
                  value={draft.prompt}
                  onChange={(event) => setDraft({ ...draft, prompt: event.target.value })}
                  className={fieldClass}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="q-type" className="text-xs font-medium text-slate-600">
                    Type
                  </label>
                  <select
                    id="q-type"
                    value={draft.questionType}
                    onChange={(event) =>
                      setDraft({ ...draft, questionType: event.target.value as QuestionType })
                    }
                    className={fieldClass}
                  >
                    {QUESTION_TYPES.map((type) => (
                      <option key={type.key} value={type.key}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="q-points" className="text-xs font-medium text-slate-600">
                    Points
                  </label>
                  <input
                    id="q-points"
                    type="number"
                    min={1}
                    max={100}
                    value={draft.points}
                    onChange={(event) => setDraft({ ...draft, points: event.target.value })}
                    className={fieldClass}
                  />
                </div>
              </div>

              {draft.questionType === "short_answer" ? (
                <div>
                  <label htmlFor="q-answer" className="text-xs font-medium text-slate-600">
                    Expected answer (case insensitive, trimmed)
                  </label>
                  <input
                    id="q-answer"
                    value={draft.expectedAnswer}
                    onChange={(event) => setDraft({ ...draft, expectedAnswer: event.target.value })}
                    className={fieldClass}
                    placeholder="mean"
                  />
                </div>
              ) : draft.questionType === "true_false" ? (
                <div>
                  <span className="text-xs font-medium text-slate-600">Correct answer</span>
                  <div className="mt-1 flex gap-2">
                    {["True", "False"].map((label, index) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setDraft({ ...draft, correctIndex: index })}
                        className={cn(
                          "rounded-lg border px-4 py-2 text-sm",
                          draft.correctIndex === index
                            ? "border-emerald-500 bg-emerald-50 font-medium text-emerald-800"
                            : "border-slate-300 text-slate-700 hover:bg-slate-50"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <span className="text-xs font-medium text-slate-600">
                    Options (tick the correct {draft.questionType === "multiple_choice" ? "answers" : "answer"})
                  </span>
                  <div className="mt-1 space-y-2">
                    {draft.options.map((option, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <input
                          type={draft.questionType === "multiple_choice" ? "checkbox" : "radio"}
                          name="correct-option"
                          checked={
                            draft.questionType === "multiple_choice"
                              ? draft.correctIndices.includes(index)
                              : draft.correctIndex === index
                          }
                          onChange={() => {
                            if (draft.questionType === "multiple_choice") {
                              const next = draft.correctIndices.includes(index)
                                ? draft.correctIndices.filter((entry) => entry !== index)
                                : [...draft.correctIndices, index].sort((a, b) => a - b);
                              setDraft({ ...draft, correctIndices: next });
                            } else {
                              setDraft({ ...draft, correctIndex: index });
                            }
                          }}
                          className="h-4 w-4 accent-emerald-600"
                          aria-label={`Option ${index + 1} is correct`}
                        />
                        <input
                          value={option}
                          onChange={(event) => {
                            const next = [...draft.options];
                            next[index] = event.target.value;
                            setDraft({ ...draft, options: next });
                          }}
                          placeholder={`Option ${index + 1}`}
                          className="h-9 flex-1 rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                        />
                        {draft.options.length > 2 ? (
                          <button
                            type="button"
                            aria-label="Remove option"
                            onClick={() =>
                              setDraft({ ...draft, options: draft.options.filter((_, i) => i !== index) })
                            }
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                  {draft.options.length < 8 ? (
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, options: [...draft.options, ""] })}
                      className="mt-2 text-xs font-medium text-emerald-700 hover:underline"
                    >
                      + Add option
                    </button>
                  ) : null}
                </div>
              )}

              <div>
                <label htmlFor="q-explanation" className="text-xs font-medium text-slate-600">
                  Explanation shown after grading (optional)
                </label>
                <textarea
                  id="q-explanation"
                  rows={2}
                  value={draft.explanation}
                  onChange={(event) => setDraft({ ...draft, explanation: event.target.value })}
                  className={fieldClass}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="submit" disabled={busy !== null}>
                {busy === "question" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {draft.id ? "Save question" : "Add question"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
                Cancel
              </Button>
              {draft.id ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-rose-700"
                  onClick={() => {
                    const question = questions.find((entry) => entry.id === draft.id);
                    if (question) void deleteQuestion(question);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              ) : null}
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
