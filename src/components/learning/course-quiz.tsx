"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Lock,
  RotateCcw,
  Trophy,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type {
  Quiz,
  QuizQuestion,
  QuizResult,
  QuizSubmissionResult,
} from "@/lib/types";

type QuizState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "not-ready"; completedLessons: number; totalLessons: number }
  | { phase: "ready"; questions: QuizQuestion[] }
  | { phase: "graded"; result: QuizSubmissionResult }
  | { phase: "error"; message: string };

export function CourseQuiz({
  courseId,
  quiz,
  signedIn,
  enrolled,
  completedLessons,
  totalLessons,
  certificateCode,
  attemptsUsed: initialAttemptsUsed,
  onCertificateIssued,
}: {
  courseId: string;
  quiz: Quiz | null;
  signedIn: boolean;
  enrolled: boolean;
  completedLessons: number;
  totalLessons: number;
  certificateCode: string | null;
  attemptsUsed: number;
  onCertificateIssued?: (code: string) => void;
}) {
  const [state, setState] = React.useState<QuizState>({ phase: "idle" });
  const [answers, setAnswers] = React.useState<Record<string, number>>({});
  const [attemptsUsed, setAttemptsUsed] = React.useState(initialAttemptsUsed);
  const [attemptsRemaining, setAttemptsRemaining] = React.useState<number | null>(
    quiz ? Math.max(quiz.max_attempts - initialAttemptsUsed, 0) : null
  );
  const [certCode, setCertCode] = React.useState<string | null>(certificateCode);
  const [submitting, setSubmitting] = React.useState(false);

  const lessonsComplete = completedLessons >= totalLessons && totalLessons > 0;

  React.useEffect(() => {
    setCertCode(certificateCode);
  }, [certificateCode]);

  const loadQuestions = React.useCallback(async () => {
    if (!signedIn) {
      setState({ phase: "error", message: "Sign in to sit the assessment." });
      return;
    }
    if (!isSupabaseConfigured()) {
      setState({ phase: "error", message: "The database is not configured." });
      return;
    }
    setState({ phase: "loading" });
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("quiz_questions_for_course", {
        target_course: courseId,
      });
      if (error) throw error;
      const rows = (data ?? []) as unknown as QuizQuestion[];
      if (!rows.length) {
        setState({
          phase: "not-ready",
          completedLessons,
          totalLessons,
        });
        return;
      }
      setState({ phase: "ready", questions: rows });
    } catch (err) {
      setState({
        phase: "error",
        message:
          err instanceof Error
            ? err.message
            : "Could not load the assessment. Try again in a moment.",
      });
    }
  }, [courseId, completedLessons, signedIn, totalLessons]);

  async function submit() {
    if (!quiz) return;
    setSubmitting(true);
    try {
      const supabase = createClient();
      const payload = Object.entries(answers).map(([questionId, answerIndex]) => ({
        question_id: questionId,
        answer_index: answerIndex,
      }));
      const { data, error } = await supabase.rpc("submit_course_quiz", {
        target_quiz: quiz.id,
        submitted: payload,
      });
      if (error) throw error;
      const rows = (data ?? []) as unknown as QuizSubmissionResult[];
      const result = rows[0];
      if (!result) throw new Error("The assessment could not be graded.");
      setState({ phase: "graded", result });
      setAttemptsUsed(result.attempts_used);
      setAttemptsRemaining(result.attempts_remaining);
      if (result.certificate_code) {
        setCertCode(result.certificate_code);
        onCertificateIssued?.(result.certificate_code);
      }
    } catch (err) {
      setState({
        phase: "error",
        message:
          err instanceof Error
            ? err.message
            : "The assessment could not be submitted. Try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  function retake() {
    setAnswers({});
    setState({ phase: "idle" });
    void loadQuestions();
  }

  if (!quiz) return null;

  /* ── Locked / not enrolled ───────────────────────────────────────────── */
  if (!signedIn || !enrolled) {
    return (
      <section
        id="assessment"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <ClipboardCheck className="h-4 w-4 text-emerald-600" />
              Final assessment
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-slate-600">
              A graded assessment of {quiz.title.replace(/ — Final Assessment$/, "")}.
              You need {quiz.pass_pct}% to pass. Passing issues your certificate
              automatically.
            </p>
          </div>
          <Badge variant="muted">Locked</Badge>
        </div>
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <p className="text-xs leading-5 text-slate-600">
            {signedIn
              ? "Enrol in the course to unlock the assessment once you finish every lesson."
              : "Sign in and enrol to unlock the assessment once you finish every lesson."}
          </p>
        </div>
      </section>
    );
  }

  /* ── Lessons not finished ───────────────────────────────────────────── */
  if (!lessonsComplete) {
    return (
      <section
        id="assessment"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <ClipboardCheck className="h-4 w-4 text-emerald-600" />
              Final assessment
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-slate-600">
              {quiz.instructions}
            </p>
          </div>
          <Badge variant="muted">Locked</Badge>
        </div>
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-xs leading-5 text-amber-900">
            Finish all {totalLessons} lessons to unlock the assessment. You have
            completed {completedLessons} so far.
          </p>
        </div>
      </section>
    );
  }

  /* ── Idle: the call to action ────────────────────────────────────────── */
  if (state.phase === "idle") {
    return (
      <section
        id="assessment"
        className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-card sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <ClipboardCheck className="h-4 w-4 text-emerald-600" />
              {quiz.title}
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-slate-600">
              {quiz.instructions}
            </p>
          </div>
          <Badge variant="default">{quiz.pass_pct}% to pass</Badge>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-emerald-100 bg-white p-3">
            <dt className="text-xs text-slate-500">Pass mark</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-900">
              {quiz.pass_pct}%
            </dd>
          </div>
          <div className="rounded-lg border border-emerald-100 bg-white p-3">
            <dt className="text-xs text-slate-500">Attempts allowed</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-900">
              {quiz.max_attempts}
            </dd>
          </div>
          <div className="col-span-2 rounded-lg border border-emerald-100 bg-white p-3 sm:col-span-1">
            <dt className="text-xs text-slate-500">Certificate</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-900">
              Issued on pass
            </dd>
          </div>
        </dl>

        {certCode ? (
          <Button asChild className="mt-5 w-full sm:w-auto">
            <Link href={`/certificates/${certCode}`}>
              <Award className="h-4 w-4" />
              View your certificate
            </Link>
          </Button>
        ) : (
          <Button
            className="mt-5 w-full sm:w-auto"
            onClick={() => void loadQuestions()}
            disabled={attemptsRemaining === 0}
          >
            {attemptsRemaining === 0 ? (
              <Lock className="h-4 w-4" />
            ) : (
              <ClipboardCheck className="h-4 w-4" />
            )}
            {attemptsRemaining === 0
              ? "No attempts remaining"
              : attemptsUsed > 0
                ? "Start another attempt"
                : "Start the assessment"}
          </Button>
        )}

        {attemptsUsed > 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            You have used {attemptsUsed} of {quiz.max_attempts} attempts
            {attemptsRemaining !== null && attemptsRemaining > 0
              ? `, ${attemptsRemaining} remaining.`
              : "."}
          </p>
        ) : null}
      </section>
    );
  }

  /* ── Loading ─────────────────────────────────────────────────────────── */
  if (state.phase === "loading") {
    return (
      <section
        id="assessment"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
      >
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          Loading your assessment…
        </p>
      </section>
    );
  }

  /* ── Error ───────────────────────────────────────────────────────────── */
  if (state.phase === "error") {
    return (
      <section
        id="assessment"
        className="rounded-xl border border-rose-200 bg-white p-5 shadow-card sm:p-6"
      >
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <AlertCircle className="h-4 w-4 text-rose-600" />
          The assessment could not be loaded
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">{state.message}</p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => void loadQuestions()}
        >
          <RotateCcw className="h-4 w-4" />
          Try again
        </Button>
      </section>
    );
  }

  /* ── Not ready (lessons not complete server-side) ────────────────────── */
  if (state.phase === "not-ready") {
    return (
      <section
        id="assessment"
        className="rounded-xl border border-amber-200 bg-white p-5 shadow-card sm:p-6"
      >
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Lock className="h-4 w-4 text-amber-600" />
          The assessment is still locked
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          You have completed {state.completedLessons} of {state.totalLessons}{" "}
          lessons. Finish the remaining lessons and try again.
        </p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => void loadQuestions()}
        >
          <RotateCcw className="h-4 w-4" />
          Check again
        </Button>
      </section>
    );
  }

  /* ── Graded ──────────────────────────────────────────────────────────── */
  if (state.phase === "graded") {
    const { result } = state;
    return (
      <section
        id="assessment"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
      >
        <div
          className={cn(
            "rounded-lg border p-4 sm:p-5",
            result.passed
              ? "border-emerald-200 bg-emerald-50"
              : "border-amber-200 bg-amber-50"
          )}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              {result.passed ? (
                <Trophy className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
              )}
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {result.passed
                    ? "Passed — your certificate is ready"
                    : "Not passed yet"}
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-700">
                  You scored{" "}
                  <strong className="font-semibold text-slate-900">
                    {Number(result.percentage).toFixed(0)}%
                  </strong>{" "}
                  ({Number(result.score)} of {Number(result.total_points)} points).
                  {result.passed
                    ? " Your certificate has been issued automatically."
                    : ` You need ${result.pass_pct}% to pass.`}
                </p>
              </div>
            </div>
            <Badge variant={result.passed ? "default" : "warning"}>
              {result.passed ? "Passed" : "Failed"}
            </Badge>
          </div>

          <div className="mt-4">
            <Progress
              value={Math.min(Number(result.percentage), 100)}
              indicatorClassName={result.passed ? "bg-emerald-500" : "bg-amber-500"}
            />
          </div>

          {result.certificate_code ? (
            <Button asChild className="mt-4 w-full sm:w-auto">
              <Link href={`/certificates/${result.certificate_code}`}>
                <Award className="h-4 w-4" />
                View your certificate
              </Link>
            </Button>
          ) : null}

          <p className="mt-3 text-xs text-slate-600">
            Attempt {result.attempts_used} of {quiz.max_attempts} ·{" "}
            {result.attempts_remaining} remaining
          </p>
        </div>

        <div className="mt-6 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Question by question
          </h3>
          {result.results.map((item, index) => (
            <QuizResultRow key={item.question_id} index={index} result={item} />
          ))}
        </div>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          {result.attempts_remaining > 0 ? (
            <Button variant="outline" onClick={retake}>
              <RotateCcw className="h-4 w-4" />
              Try again ({result.attempts_remaining} left)
            </Button>
          ) : null}
          <Button asChild variant="ghost">
            <Link href="/learning">Back to the Learning Centre</Link>
          </Button>
        </div>
      </section>
    );
  }

  /* ── Ready: the question paper ───────────────────────────────────────── */
  const questions = state.questions;
  const answered = Object.keys(answers).length;
  const allAnswered = answered === questions.length;

  return (
    <section
      id="assessment"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <ClipboardCheck className="h-4 w-4 text-emerald-600" />
            {quiz.title}
          </h2>
          <p className="mt-1.5 text-sm leading-6 text-slate-600">
            {quiz.instructions}
          </p>
        </div>
        <Badge variant="muted">{questions.length} questions</Badge>
      </div>

      <div className="mt-5 space-y-4">
        {questions.map((question, index) => (
          <QuizQuestionRow
            key={question.question_id}
            index={index}
            question={question}
            value={answers[question.question_id]}
            onChange={(answerIndex) =>
              setAnswers((prev) => ({ ...prev, [question.question_id]: answerIndex }))
            }
          />
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-600">
          {allAnswered
            ? `All ${questions.length} questions answered.`
            : `${answered} of ${questions.length} answered.`}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="ghost" onClick={retake}>
            <RotateCcw className="h-4 w-4" />
            Clear answers
          </Button>
          <Button onClick={() => void submit()} disabled={!allAnswered || submitting}>
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ClipboardCheck className="h-4 w-4" />
            )}
            {submitting ? "Grading…" : "Submit for grading"}
          </Button>
        </div>
      </div>
    </section>
  );
}

/* ── One question ───────────────────────────────────────────────────────── */

function QuizQuestionRow({
  index,
  question,
  value,
  onChange,
}: {
  index: number;
  question: QuizQuestion;
  value: number | undefined;
  onChange: (answerIndex: number) => void;
}) {
  return (
    <fieldset className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
      <legend className="px-1 text-sm font-semibold text-slate-900">
        <span className="text-slate-400">{index + 1}.</span> {question.prompt}
      </legend>
      <div className="mt-3 space-y-2">
        {question.options.map((option, optionIndex) => {
          const selected = value === optionIndex;
          return (
            <label
              key={`${question.question_id}-${optionIndex}`}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-md border bg-white p-3 text-sm transition-colors",
                selected
                  ? "border-emerald-500 ring-1 ring-emerald-500"
                  : "border-slate-200 hover:border-slate-300"
              )}
            >
              <input
                type="radio"
                name={question.question_id}
                value={optionIndex}
                checked={selected}
                onChange={() => onChange(optionIndex)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-600"
              />
              <span className="leading-6 text-slate-700">{option}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/* ── One graded question ────────────────────────────────────────────────── */

function QuizResultRow({
  index,
  result,
}: {
  index: number;
  result: QuizResult;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border p-4",
        result.correct ? "border-emerald-200 bg-emerald-50/50" : "border-rose-200 bg-rose-50/50"
      )}
    >
      <div className="flex items-start gap-3">
        {result.correct ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        ) : (
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">
            <span className="text-slate-400">{index + 1}.</span> {result.prompt}
          </p>

          <dl className="mt-2.5 space-y-1.5 text-sm">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Correct answer
              </dt>
              <dd className="font-medium text-emerald-800">
                {result.correct_option}
              </dd>
            </div>
            {!result.correct ? (
              <div className="flex flex-wrap items-baseline gap-x-2">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Your answer
                </dt>
                <dd className="font-medium text-rose-800">
                  {result.your_option ?? "Not answered"}
                </dd>
              </div>
            ) : null}
          </dl>

          {result.explanation ? (
            <p className="mt-2.5 rounded-md bg-white/70 p-3 text-sm leading-6 text-slate-600">
              {result.explanation}
            </p>
          ) : null}

          <p className="mt-2 text-xs text-slate-500">
            {result.points_awarded} of {result.points} point
            {result.points === 1 ? "" : "s"}
          </p>
        </div>
      </div>
    </div>
  );
}
