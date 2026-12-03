"use client";

import * as React from "react";
import Prism from "prismjs";
import "prismjs/components/prism-python";
import { AlertCircle, CheckCircle2, Loader2, Play, RotateCcw, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type TestOutcome = { name: string; passed: boolean; message: string };

type RunState =
  | { phase: "idle" }
  | { phase: "running" }
  | {
      phase: "done";
      ok: boolean;
      stdout: string;
      stderr: string;
      error: string | null;
      tests: TestOutcome[];
      passed: boolean;
      passedTests: number;
      totalTests: number;
      durationMs: number | null;
    }
  | { phase: "unconfigured"; message: string }
  | { phase: "error"; message: string };

/**
 * Python practice environment.
 *
 * Code leaves the browser only to reach `/api/learning/code/run`, which hands it
 * to the isolated evaluation service. When that service is not deployed the
 * editor explicitly says execution is unavailable — it never fakes a result.
 */
export function CodePlayground({
  exerciseId,
  exerciseTitle,
  promptMd,
  starterCode,
  tests,
  signedIn,
  initiallySolved,
  initialCode,
}: {
  exerciseId: string;
  exerciseTitle: string;
  promptMd: string;
  starterCode: string;
  tests: { name: string; code: string }[];
  signedIn: boolean;
  initiallySolved: boolean;
  initialCode?: string | null;
}) {
  const [code, setCode] = React.useState(initialCode || starterCode || "");
  const [run, setRun] = React.useState<RunState>({ phase: "idle" });
  const [solved, setSolved] = React.useState(initiallySolved);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  function insertTab(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Tab") return;
    event.preventDefault();
    const target = event.currentTarget;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const next = `${code.slice(0, start)}    ${code.slice(end)}`;
    setCode(next);
    requestAnimationFrame(() => {
      target.selectionStart = target.selectionEnd = start + 4;
    });
  }

  async function execute() {
    if (!signedIn) {
      setRun({ phase: "error", message: "Sign in to run code." });
      return;
    }
    setRun({ phase: "running" });
    try {
      const response = await fetch("/api/learning/code/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code, exerciseId }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        configured?: boolean;
        message?: string;
        stdout?: string;
        stderr?: string;
        error?: string | null;
        tests?: TestOutcome[];
        passed?: boolean;
        passed_tests?: number;
        total_tests?: number;
        duration_ms?: number | null;
      };

      if (data.configured === false) {
        setRun({ phase: "unconfigured", message: data.message ?? "Python execution is not configured." });
        return;
      }
      if (!response.ok) {
        setRun({ phase: "error", message: data.message ?? "The run failed." });
        return;
      }

      setRun({
        phase: "done",
        ok: Boolean(data.ok),
        stdout: data.stdout ?? "",
        stderr: data.stderr ?? "",
        error: data.error ?? null,
        tests: data.tests ?? [],
        passed: Boolean(data.passed),
        passedTests: data.passed_tests ?? 0,
        totalTests: data.total_tests ?? 0,
        durationMs: data.duration_ms ?? null,
      });
      if (data.passed) setSolved(true);
    } catch {
      setRun({ phase: "error", message: "Could not reach the code runner. Check your connection." });
    }
  }

  const lineCount = Math.max(code.split("\n").length, 8);
  const highlighted = React.useMemo(
    () => Prism.highlight(code + "\n", Prism.languages.python, "python"),
    [code]
  );

  return (
    <div className="space-y-4">
      {promptMd ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">{exerciseTitle}</h3>
            {solved ? (
              <Badge variant="default">
                <CheckCircle2 className="mr-1 h-3 w-3" /> Solved
              </Badge>
            ) : (
              <Badge variant="muted">{tests.length} check{tests.length === 1 ? "" : "s"}</Badge>
            )}
          </div>
          <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-6 text-slate-600">
            {promptMd}
          </pre>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-card">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-2">
          <span className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Terminal className="h-3.5 w-3.5 text-emerald-400" />
            main.py
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCode(starterCode || "")}
              className="rounded px-2 py-1 text-xs text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200"
            >
              <RotateCcw className="mr-1 inline h-3 w-3" />
              Reset
            </button>
            <Button size="sm" onClick={() => void execute()} disabled={run.phase === "running"}>
              {run.phase === "running" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {run.phase === "running" ? "Running…" : "Run code"}
            </Button>
          </div>
        </div>

        <div className="flex">
          <div
            aria-hidden
            className="select-none border-r border-slate-800 px-2 py-3 text-right font-mono text-[13px] leading-6 text-slate-600"
          >
            {Array.from({ length: lineCount }, (_, index) => (
              <div key={index}>{index + 1}</div>
            ))}
          </div>
          <div className="relative min-w-0 flex-1">
            <pre
              aria-hidden
              className="code-syntax pointer-events-none absolute inset-0 overflow-hidden whitespace-pre px-3 py-3 font-mono text-[13px] leading-6 text-slate-200"
            >
              <code dangerouslySetInnerHTML={{ __html: highlighted }} />
            </pre>
            <textarea
              ref={textareaRef}
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                const pre = event.currentTarget.previousElementSibling as HTMLElement | null;
                if (pre) pre.scrollTop = event.currentTarget.scrollTop;
              }}
              onScroll={(event) => {
                const pre = event.currentTarget.previousElementSibling as HTMLElement | null;
                if (pre) {
                  pre.scrollTop = event.currentTarget.scrollTop;
                  pre.scrollLeft = event.currentTarget.scrollLeft;
                }
              }}
              onKeyDown={insertTab}
              spellCheck={false}
              aria-label="Python code editor"
              className="relative min-h-[220px] w-full resize-y whitespace-pre overflow-auto bg-transparent px-3 py-3 font-mono text-[13px] leading-6 text-transparent caret-emerald-300 outline-none placeholder:text-slate-600"
              placeholder="# Write Python here, then press Run code"
            />
          </div>
        </div>
      </div>

      {run.phase === "unconfigured" ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-xs leading-5 text-amber-900">
            {run.message} The editor, exercises and grading interface are live; execution starts as
            soon as the sandbox service is reachable.
          </p>
        </div>
      ) : null}

      {run.phase === "error" ? (
        <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <p className="text-xs leading-5 text-rose-900">{run.message}</p>
        </div>
      ) : null}

      {run.phase === "done" ? (
        <div className="space-y-3">
          <div
            className={cn(
              "rounded-lg border p-3",
              run.passed ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-white"
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900">
                {run.passed
                  ? "All checks passed"
                  : run.ok
                    ? "Code ran — some checks failed"
                    : "Your code raised an error"}
              </p>
              <span className="text-xs text-slate-500">
                {run.totalTests > 0 ? `${run.passedTests}/${run.totalTests} checks · ` : ""}
                {run.durationMs != null ? `${run.durationMs} ms` : ""}
              </span>
            </div>

            {run.error ? (
              <pre className="mt-2 whitespace-pre-wrap rounded bg-rose-50 p-2 font-mono text-xs text-rose-800">
                {run.error}
              </pre>
            ) : null}

            {run.totalTests > 0 ? (
              <ul className="mt-2 space-y-1">
                {run.tests.map((test) => (
                  <li key={test.name} className="flex items-start gap-2 text-xs">
                    {test.passed ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                    )}
                    <span className={test.passed ? "text-slate-600" : "text-rose-800"}>
                      {test.name}
                      {!test.passed && test.message ? ` — ${test.message}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                This exercise has no automated checks yet, so nothing is graded.
              </p>
            )}
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
            <div className="border-b border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-400">
              Output
            </div>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap p-3 font-mono text-xs leading-5 text-slate-200">
              {run.stdout || (run.stderr ? "" : "No output.")}
              {run.stderr ? `${run.stdout ? "\n" : ""}[stderr]\n${run.stderr}` : ""}
            </pre>
          </div>
        </div>
      ) : null}
    </div>
  );
}
