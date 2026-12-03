import { NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import {
  csvToTable,
  isExportFormat,
  jsonToTable,
  renderExport,
  type ExportFormat,
} from "@/lib/export-formats";

export const dynamic = "force-dynamic";

/**
 * GET /api/datasets/:id/export?format=csv|json|xlsx|zip
 *
 * The member-facing download. A dataset that was uploaded to SYNTRIX is
 * converted on the server into the format that was asked for — the same
 * conversion the developer API performs, so a member and an API client
 * receive byte-identical files.
 *
 * A catalogue entry has no file on SYNTRIX and answers with the publisher's
 * own location instead, exactly as the dataset page does.
 */
export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "Supabase is not configured." },
      { status: 503 }
    );
  }

  const url = new URL(request.url);
  const requested = (url.searchParams.get("format") ?? "csv").toLowerCase();
  const format: ExportFormat = isExportFormat(requested) ? requested : "csv";

  const { data: dataset } = await supabase
    .from("datasets")
    .select(
      "id, title, slug, status, visibility, file_path, file_url, file_format, uploaded_by, is_catalogue_entry, source_url, source_name"
    )
    .eq("id", params.id)
    .maybeSingle();

  if (!dataset) {
    return NextResponse.json({ ok: false, message: "That dataset does not exist." }, { status: 404 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const viewerId = user?.id ?? null;

  const { data: viewerProfile } = viewerId
    ? await supabase.from("profiles").select("role").eq("id", viewerId).maybeSingle()
    : { data: null };
  const isPrivileged = ["admin", "super_admin", "dataset_moderator"].includes(
    viewerProfile?.role ?? ""
  );
  const isOwner = viewerId !== null && viewerId === dataset.uploaded_by;
  const isPublic = dataset.status === "approved" && dataset.visibility === "public";

  if (!isPublic && !isOwner && !isPrivileged) {
    return NextResponse.json(
      { ok: false, message: "That dataset is not published yet." },
      { status: 403 }
    );
  }

  if (!dataset.file_path) {
    return NextResponse.json({
      ok: true,
      kind: "catalogue_entry",
      message:
        "This dataset is published by the source organisation rather than hosted on SYNTRIX, so there is no file to convert.",
      title: dataset.title,
      publisher: dataset.source_name,
      source_url: dataset.source_url ?? null,
    });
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
  const sourceFormat = (dataset.file_format ?? "csv").toLowerCase();

  // Only tabular sources can be converted; anything else is served as it is.
  if (sourceFormat !== "csv" && sourceFormat !== "json") {
    const buffer = Buffer.from(raw, "utf8");
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${dataset.slug}.${sourceFormat}"`,
        "Content-Length": String(buffer.length),
      },
    });
  }

  let table;
  try {
    table = sourceFormat === "json" ? jsonToTable(JSON.parse(raw)) : csvToTable(raw);
  } catch {
    return NextResponse.json(
      { ok: false, message: "The dataset file could not be parsed." },
      { status: 500 }
    );
  }

  const { body, mediaType, extension } = renderExport(table, format);
  const buffer = typeof body === "string" ? Buffer.from(body, "utf8") : body;

  await supabase.rpc("record_dataset_download", { dataset_id: dataset.id });

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": mediaType,
      "Content-Disposition": `attachment; filename="${dataset.slug}.${extension}"`,
      "Content-Length": String(buffer.length),
      "X-Dataset-Format": format,
    },
  });
}
