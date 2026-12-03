import { NextResponse } from "next/server";
import { runPython, runSql, sandboxConfigured, type SandboxRun } from "@/lib/ai/sandbox";
import { tableToCsvText } from "@/lib/ai/dataset";
import { LabError, labContext, loadDataset } from "@/lib/ai/lab";
import { AI_SANDBOX_MAX_ROWS } from "@/lib/constants";
import { aiExecuteSchema } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/ai/lab/execute  { language, code, datasetId? }
 *
 * Python runs in the isolated evaluation service; SQL runs in its read-only
 * SQLite sandbox. Every attempt is written to ai_executions, including the
 * "service not deployed" case, so execution history is truthful.
 */
export async function POST(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to run code." }, { status: 401 });
  }

  const limit = checkRateLimit(`ai-exec:${context.user.id}`, 12, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ ok: false, message: "Too many executions. Wait a minute." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }
  const parsed = aiExecuteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid execution request." },
      { status: 422 }
    );
  }
  const input = parsed.data;

  let csv: string | null = null;
  let columns: string[] = [];
  let rows: (string | number | boolean | null)[][] = [];
  let datasetRowCount = 0;

  if (input.datasetId) {
    try {
      const loaded = await loadDataset(context, input.datasetId);
      datasetRowCount = loaded.table.rows.length;
      if (input.language === "python") {
        csv = tableToCsvText(loaded.table, AI_SANDBOX_MAX_ROWS);
      } else {
        columns = loaded.table.headers;
        rows = loaded.table.rows
          .slice(0, AI_SANDBOX_MAX_ROWS)
          .map((row) => columns.map((column) => (row[column] as string | number | boolean | null) ?? null));
      }
    } catch (error) {
      if (error instanceof LabError) {
        return NextResponse.json({ ok: false, message: error.message }, { status: error.status });
      }
      throw error;
    }
  }

  if (input.language === "sql" && columns.length === 0) {
    return NextResponse.json(
      { ok: false, message: "Select a dataset before running SQL — queries execute against its rows." },
      { status: 422 }
    );
  }

  const run: SandboxRun = input.language === "python"
    ? await runPython(input.code, [], csv)
    : await runSql(columns, rows, input.code, 200);

  const { data: saved } = await context.supabase
    .from("ai_executions")
    .insert({
      workspace_id: context.workspaceId,
      profile_id: context.user.id,
      language: input.language,
      code: input.code,
      dataset_id: input.datasetId ?? null,
      status: run.status,
      stdout: run.stdout.slice(0, 20_000) || null,
      stderr: run.stderr.slice(0, 20_000) || null,
      result: run.sql
        ? {
            columns: run.sql.columns,
            rows: run.sql.rows,
            rowCount: run.sql.rowCount,
            truncated: run.sql.truncated,
          }
        : { tests: run.tests },
      duration_ms: run.durationMs,
      exit_code: run.exitCode,
    })
    .select("id")
    .single();

  if (!sandboxConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        executionId: saved?.id ?? null,
        status: "unavailable",
        message: run.error,
        configured: false,
        rowsAvailable: datasetRowCount,
      },
      { status: 503 }
    );
  }

  return NextResponse.json({
    ok: run.ok,
    executionId: saved?.id ?? null,
    status: run.status,
    configured: true,
    stdout: run.stdout,
    stderr: run.stderr,
    error: run.error,
    durationMs: run.durationMs,
    exitCode: run.exitCode,
    tests: run.tests,
    sql: run.sql ?? null,
    rowsAvailable: datasetRowCount,
    truncatedInput: datasetRowCount > AI_SANDBOX_MAX_ROWS,
  });
}
