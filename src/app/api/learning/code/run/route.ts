import { NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const MAX_CODE_LENGTH = 20_000;

type SandboxResult = {
  ok: boolean;
  stdout: string;
  stderr: string;
  error: string | null;
  tests: { name: string; passed: boolean; message: string }[];
  duration_ms: number;
};

/**
 * POST /api/learning/code/run — run learner Python in the isolated sandbox.
 *
 * The Next.js server never executes Python itself. It forwards the snippet to
 * the separate evaluation service (`PYTHON_EXECUTION_URL`), which runs the code
 * in a resource-limited child process inside its own container. When that
 * service is not deployed, this route says so plainly instead of pretending to
 * run anything.
 */
export async function POST(request: Request) {
  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, message: "Sign in to run code." }, { status: 401 });
  }

  const limited = checkRateLimit(`code-run:${user.id}`, 20, 60_000);
  if (!limited.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many runs. Wait a moment and try again." },
      { status: 429 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as { code?: string; exerciseId?: string };
  const code = typeof body.code === "string" ? body.code : "";
  if (!code.trim()) {
    return NextResponse.json({ ok: false, message: "Write some code first." }, { status: 400 });
  }
  if (code.length > MAX_CODE_LENGTH) {
    return NextResponse.json({ ok: false, message: "Code is too long." }, { status: 400 });
  }

  const endpoint = process.env.PYTHON_EXECUTION_URL;
  const token = process.env.SYNTRIX_EVAL_TOKEN;

  let tests: { name: string; code: string }[] = [];
  let exercise: { id: string; course_id: string | null; lesson_id: string | null } | null = null;

  if (body.exerciseId) {
    // Test assertions are hidden from the browser at the column level, so the
    // server reads them with the service role after checking the learner may
    // see the exercise at all.
    const { data: visible } = await supabase
      .from("coding_exercises")
      .select("id, course_id, lesson_id, is_published")
      .eq("id", body.exerciseId)
      .maybeSingle();
    if (!visible || !visible.is_published) {
      return NextResponse.json({ ok: false, message: "Exercise not found." }, { status: 404 });
    }

    const admin = createAdminClient();
    const { data: full } = admin
      ? await admin
          .from("coding_exercises")
          .select("id, course_id, lesson_id, test_cases")
          .eq("id", body.exerciseId)
          .maybeSingle()
      : { data: null };

    exercise = { id: visible.id, course_id: visible.course_id, lesson_id: visible.lesson_id };
    const cases = (full?.test_cases ?? []) as { name?: string; code?: string }[];
    tests = cases
      .filter((test) => typeof test.code === "string" && test.code.trim())
      .map((test, index) => ({ name: test.name || `Check ${index + 1}`, code: test.code as string }));
  }

  if (!endpoint) {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        message:
          "Python execution is not configured. The isolated evaluation service must be deployed and PYTHON_EXECUTION_URL set before code can run.",
      },
      { status: 503 }
    );
  }

  let result: SandboxResult;
  try {
    const response = await fetch(`${endpoint.replace(/\/$/, "")}/execute`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { "x-syntrix-token": token } : {}),
      },
      body: JSON.stringify({ code, tests }),
      // The service enforces its own 6s limit; this is the outer safety net.
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return NextResponse.json(
        {
          ok: false,
          configured: true,
          message:
            response.status === 401
              ? "The execution service rejected this request. Check SYNTRIX_EVAL_TOKEN."
              : `Execution service error (${response.status}). ${detail.slice(0, 300)}`,
        },
        { status: 502 }
      );
    }

    result = (await response.json()) as SandboxResult;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        configured: true,
        message: "Could not reach the Python execution service. Check PYTHON_EXECUTION_URL.",
      },
      { status: 502 }
    );
  }

  const passedTests = (result.tests ?? []).filter((test) => test.passed).length;
  const totalTests = (result.tests ?? []).length;
  const passed = Boolean(result.ok) && totalTests > 0 && passedTests === totalTests;

  // Every graded run against a stored exercise is recorded for the learner and
  // visible to the instructor; free runs in the playground are not.
  if (exercise) {
    await supabase.from("coding_submissions").insert({
      exercise_id: exercise.id,
      profile_id: user.id,
      code,
      passed,
      passed_tests: passedTests,
      total_tests: totalTests,
      test_results: result.tests ?? [],
      duration_ms: result.duration_ms ?? null,
    });

    if (passed && exercise.lesson_id) {
      await supabase.rpc("record_lesson_access", { target_lesson: exercise.lesson_id });
    }
  }

  return NextResponse.json({
    ok: result.ok,
    configured: true,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    error: result.error ?? null,
    tests: result.tests ?? [],
    passed,
    passed_tests: passedTests,
    total_tests: totalTests,
    duration_ms: result.duration_ms ?? null,
  });
}
