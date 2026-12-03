/**
 * SYNTRIX — sandbox client.
 *
 * Execution happens in the separately deployed Python service, never in the
 * Next.js process. When the service is not configured the callers report that
 * honestly: no simulated output, no fake success.
 */

export type SandboxTest = { name: string; code: string };

export type SandboxRun = {
  configured: boolean;
  ok: boolean;
  stdout: string;
  stderr: string;
  error: string | null;
  durationMs: number | null;
  exitCode: number | null;
  tests: { name: string; passed: boolean; message: string }[];
  sql?: {
    columns: string[];
    rows: (string | number | null)[][];
    rowCount: number;
    truncated: boolean;
  };
  status: "succeeded" | "failed" | "timeout" | "unavailable" | "error";
};

const UNAVAILABLE: SandboxRun = {
  configured: false,
  ok: false,
  stdout: "",
  stderr: "",
  error:
    "Code execution is not configured on this deployment. A server administrator must deploy python/evaluation-service and set PYTHON_EXECUTION_URL and SYNTRIX_EVAL_TOKEN.",
  durationMs: null,
  exitCode: null,
  tests: [],
  status: "unavailable",
};

export function sandboxConfigured(): boolean {
  return Boolean(process.env.PYTHON_EXECUTION_URL && process.env.SYNTRIX_EVAL_TOKEN);
}

function endpoint(path: string): string | null {
  const base = process.env.PYTHON_EXECUTION_URL?.replace(/\/$/, "");
  return base ? `${base}${path}` : null;
}

function headers(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "x-syntrix-token": process.env.SYNTRIX_EVAL_TOKEN ?? "",
  };
}

export async function runPython(code: string, tests: SandboxTest[] = [], csv?: string | null): Promise<SandboxRun> {
  const url = endpoint("/execute");
  if (!url) return UNAVAILABLE;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ code, tests, ...(csv ? { csv } : {}) }),
      signal: AbortSignal.timeout(20_000),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      return {
        configured: true,
        ok: false,
        stdout: "",
        stderr: "",
        error: `The sandbox returned ${response.status}.`,
        durationMs: null,
        exitCode: null,
        tests: [],
        status: response.status === 408 ? "timeout" : "error",
      };
    }
    const timedOut = typeof data.error === "string" && data.error.toLowerCase().includes("time limit");
    return {
      configured: true,
      ok: Boolean(data.ok),
      stdout: String(data.stdout ?? ""),
      stderr: String(data.stderr ?? ""),
      error: data.error ?? null,
      durationMs: typeof data.duration_ms === "number" ? data.duration_ms : null,
      exitCode: typeof data.exit_code === "number" ? data.exit_code : null,
      tests: Array.isArray(data.tests) ? data.tests : [],
      status: data.ok ? "succeeded" : timedOut ? "timeout" : "failed",
    };
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    return {
      configured: true,
      ok: false,
      stdout: "",
      stderr: "",
      error: timedOut ? "The sandbox did not respond within 20 seconds." : "Could not reach the sandbox service.",
      durationMs: null,
      exitCode: null,
      tests: [],
      status: timedOut ? "timeout" : "error",
    };
  }
}

export async function runSql(
  columns: string[],
  rows: (string | number | boolean | null)[][],
  sql: string,
  maxRows = 200
): Promise<SandboxRun> {
  const url = endpoint("/sql");
  if (!url) return UNAVAILABLE;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ columns, rows, sql, max_rows: maxRows }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      return {
        configured: true,
        ok: false,
        stdout: "",
        stderr: "",
        error: `The SQL sandbox returned ${response.status}.`,
        durationMs: null,
        exitCode: null,
        tests: [],
        status: "error",
      };
    }
    if (!data.ok) {
      return {
        configured: true,
        ok: false,
        stdout: "",
        stderr: "",
        error: String(data.error ?? "The query failed."),
        durationMs: typeof data.duration_ms === "number" ? data.duration_ms : null,
        exitCode: null,
        tests: [],
        status: "failed",
      };
    }
    return {
      configured: true,
      ok: true,
      stdout: "",
      stderr: "",
      error: null,
      durationMs: typeof data.duration_ms === "number" ? data.duration_ms : null,
      exitCode: 0,
      tests: [],
      status: "succeeded",
      sql: {
        columns: Array.isArray(data.columns) ? data.columns.map(String) : [],
        rows: Array.isArray(data.rows) ? data.rows : [],
        rowCount: Number(data.row_count ?? 0),
        truncated: Boolean(data.truncated),
      },
    };
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    return {
      configured: true,
      ok: false,
      stdout: "",
      stderr: "",
      error: timedOut ? "The query did not finish within 15 seconds." : "Could not reach the sandbox service.",
      durationMs: null,
      exitCode: null,
      tests: [],
      status: timedOut ? "timeout" : "error",
    };
  }
}
