import { NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { buildPreview, clampText } from "@/lib/dataset-preview";

/**
 * GET /api/datasets/:id/preview
 *
 * Returns the real first rows of the dataset file together with column
 * statistics computed from those rows. The file is read on the server with
 * the service role so private files stay private; the response contains
 * only the sample rows and the summary statistics.
 *
 * Only an approved dataset is previewable by the public. The owner and
 * moderators may preview their own pending work.
 */
export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "Supabase is not configured." },
      { status: 503 }
    );
  }

  const { data: dataset, error } = await supabase
    .from("datasets")
    .select("id, title, status, file_path, file_url, file_format, file_size, uploaded_by")
    .eq("id", params.id)
    .single();

  if (error || !dataset) {
    return NextResponse.json({ ok: false, message: "Dataset not found." }, { status: 404 });
  }

  const { data: authData } = await supabase.auth.getUser();
  const viewerId = authData?.user?.id ?? null;
  const { data: viewer } = viewerId
    ? await supabase.from("profiles").select("role").eq("id", viewerId).single()
    : { data: null };
  const isPrivileged =
    viewer?.role === "admin" ||
    viewer?.role === "super_admin" ||
    viewer?.role === "dataset_moderator";
  const isOwner = viewerId !== null && viewerId === dataset.uploaded_by;

  if (dataset.status !== "approved" && !isOwner && !isPrivileged) {
    return NextResponse.json(
      { ok: false, message: "This dataset is not published yet." },
      { status: 403 }
    );
  }

  if (!dataset.file_path) {
    return NextResponse.json(
      {
        ok: false,
        message: "No preview is available for this catalogue entry.",
        catalogue: true,
      },
      { status: 404 }
    );
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, message: "Storage is not configured." },
      { status: 503 }
    );
  }

  const { data: file, error: downloadError } = await admin.storage
    .from("datasets")
    .download(dataset.file_path);

  if (downloadError || !file) {
    return NextResponse.json(
      { ok: false, message: "The dataset file could not be read." },
      { status: 500 }
    );
  }

  const raw = await file.text();
  const { text, truncated } = clampText(raw);
  const preview = buildPreview(text);

  return NextResponse.json({
    ok: true,
    datasetId: dataset.id,
    title: dataset.title,
    fileFormat: dataset.file_format,
    fileSize: dataset.file_size,
    totalRows: preview.totalRows,
    sampledRows: preview.sampledRows,
    columns: preview.columns,
    rows: preview.rows,
    truncated: truncated || preview.truncated,
  });
}
