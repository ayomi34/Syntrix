import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { LabError, labContext, storeDataset } from "@/lib/ai/lab";
import { AI_DATASET_MAX_BYTES } from "@/lib/constants";
import { validateAiDatasetFile } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/ai/lab/datasets — datasets in the caller's workspace. */
export async function GET() {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to use the AI Lab." }, { status: 401 });
  }
  const { data, error } = await context.supabase
    .from("ai_datasets")
    .select("id, name, description, source, file_name, file_size, row_count, column_count, columns, created_at, repository_dataset_id")
    .eq("profile_id", context.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, datasets: data ?? [] });
}

/**
 * POST /api/ai/lab/datasets — multipart upload of a CSV/TSV/XLSX dataset.
 *
 * The file is parsed and profiled before it is stored, so a malformed upload
 * is rejected without leaving an orphan object or row behind.
 */
export async function POST(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to upload datasets." }, { status: 401 });
  }

  const limit = checkRateLimit(`ai-upload:${context.user.id}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many uploads. Try again in a minute." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid upload." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, message: "Attach a CSV, TSV, XLSX or XLS file." }, { status: 400 });
  }

  const validationError = validateAiDatasetFile(file);
  if (validationError) {
    return NextResponse.json({ ok: false, message: validationError }, { status: 400 });
  }
  if (file.size > AI_DATASET_MAX_BYTES) {
    return NextResponse.json({ ok: false, message: "Files are limited to 25 MB." }, { status: 413 });
  }

  const name = (form.get("name") as string | null)?.trim() || file.name.replace(/\.[^.]+$/, "");
  const description = (form.get("description") as string | null)?.trim() || null;
  if (name.length < 2 || name.length > 120) {
    return NextResponse.json({ ok: false, message: "Give the dataset a name of 2 to 120 characters." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const checksum = createHash("sha256").update(buffer).digest("hex");

  try {
    const dataset = await storeDataset(context, {
      buffer,
      fileName: file.name,
      name,
      description,
      source: "upload",
      checksum,
    });
    return NextResponse.json({ ok: true, dataset });
  } catch (error) {
    if (error instanceof LabError) {
      return NextResponse.json({ ok: false, message: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "The dataset could not be processed.";
    return NextResponse.json({ ok: false, message }, { status: 422 });
  }
}
