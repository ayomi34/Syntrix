import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { LabError, labContext, storeDataset } from "@/lib/ai/lab";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/ai/lab/datasets/import  { repositoryDatasetId }
 *
 * Copies a repository dataset the caller is allowed to read into their private
 * AI Lab workspace, so analysis never mutates the repository record and the
 * original licensing metadata is preserved by reference.
 */
export async function POST(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to import datasets." }, { status: 401 });
  }

  const limit = checkRateLimit(`ai-import:${context.user.id}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ ok: false, message: "Too many imports. Try again shortly." }, { status: 429 });
  }

  let body: { repositoryDatasetId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }
  if (!body.repositoryDatasetId) {
    return NextResponse.json({ ok: false, message: "Choose a dataset to import." }, { status: 400 });
  }

  // RLS decides whether this row is visible to the caller.
  const { data: repository, error } = await context.supabase
    .from("datasets")
    .select("id, title, description, file_path, file_url, file_format, uploaded_by")
    .eq("id", body.repositoryDatasetId)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  if (!repository) {
    return NextResponse.json({ ok: false, message: "Dataset not found or not available to you." }, { status: 404 });
  }
  if (!repository.file_path) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "This is a catalogue entry hosted by the publisher. Download it from the source, then upload it to your AI Lab.",
      },
      { status: 422 }
    );
  }

  const fileNameFromPath = repository.file_path.split("/").pop() ?? "dataset.csv";
  const extension = fileNameFromPath.split(".").pop()?.toLowerCase() ?? "";
  if (!["csv", "tsv", "txt", "xlsx", "xls"].includes(extension)) {
    return NextResponse.json(
      {
        ok: false,
        message: `This dataset is stored as .${extension}. AI Lab analysis supports CSV, TSV, XLSX and XLS — download it, convert it, then upload.`,
      },
      { status: 422 }
    );
  }

  // The RLS read above authorised this file; the service role only signs the
  // storage read so bucket policies cannot block a permitted import.
  const admin = createAdminClient();
  const reader = admin ?? context.supabase;
  const { data: file, error: downloadError } = await reader.storage.from("datasets").download(repository.file_path);
  if (downloadError || !file) {
    return NextResponse.json(
      { ok: false, message: `Could not read the dataset file: ${downloadError?.message ?? "unknown error"}.` },
      { status: 500 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const checksum = createHash("sha256").update(buffer).digest("hex");

  try {
    const dataset = await storeDataset(context, {
      buffer,
      fileName: fileNameFromPath,
      name: repository.title.slice(0, 120),
      description: repository.description?.slice(0, 600) ?? null,
      source: "repository",
      repositoryDatasetId: repository.id,
      checksum,
    });
    return NextResponse.json({ ok: true, dataset });
  } catch (error) {
    if (error instanceof LabError) {
      return NextResponse.json({ ok: false, message: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Import failed." },
      { status: 422 }
    );
  }
}
