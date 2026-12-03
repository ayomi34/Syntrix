import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { withApiKey } from "@/lib/api-keys";
import {
  csvToTable,
  isExportFormat,
  jsonToTable,
  renderExport,
  type ExportFormat,
} from "@/lib/export-formats";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/datasets/:id/download?format=csv|json|xlsx|zip
 *
 * Serves the dataset itself. A file stored on SYNTRIX is converted into the
 * requested format; a catalogue entry has no file of its own and answers with
 * the publisher's own location, exactly as the interface does.
 *
 * The download counter moves here, on the server, once a usable response
 * exists — never for a request that failed.
 */
export const GET = withApiKey(
  async (request, { key, params }) => {
    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json(
        { ok: false, error: { code: 503, message: "The API is not configured." } },
        { status: 503 }
      );
    }

    const url = new URL(request.url);
    const requested = (url.searchParams.get("format") ?? "csv").toLowerCase();
    const format: ExportFormat = isExportFormat(requested) ? requested : "csv";

    const { data: allowed } = await admin.rpc("api_dataset_access", {
      target: params.id,
      requester: key.profileId,
    });
    if (!allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: 404, message: "No dataset with that identifier is available." },
        },
        { status: 404 }
      );
    }

    const { data: dataset } = await admin
      .from("datasets")
      .select("id, title, slug, file_path, file_url, file_format, is_catalogue_entry, source_url, source_name")
      .eq("id", params.id)
      .maybeSingle();

    if (!dataset) {
      return NextResponse.json(
        { ok: false, error: { code: 404, message: "No dataset with that identifier." } },
        { status: 404 }
      );
    }

    if (!dataset.file_path) {
      return NextResponse.json({
        ok: true,
        data: {
          kind: "catalogue_entry",
          message:
            "This dataset is published by the source organisation rather than hosted on SYNTRIX. The publisher's location is returned instead of a file.",
          title: dataset.title,
          publisher: dataset.source_name,
          source_url: dataset.source_url ?? null,
          formats_available: null,
        },
      });
    }

    const { data: file, error: downloadError } = await admin.storage
      .from("datasets")
      .download(dataset.file_path);

    if (downloadError || !file) {
      return NextResponse.json(
        { ok: false, error: { code: 500, message: "The file could not be read." } },
        { status: 500 }
      );
    }

    const raw = await file.text();
    const sourceFormat = (dataset.file_format ?? "csv").toLowerCase();

    // Only a tabular source can be converted; anything else is served as it is.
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

    const table =
      sourceFormat === "json"
        ? jsonToTable(JSON.parse(raw))
        : csvToTable(raw);

    const { body, mediaType, extension } = renderExport(table, format);
    const buffer = typeof body === "string" ? Buffer.from(body, "utf8") : body;

    await admin.rpc("record_dataset_download", { dataset_id: dataset.id });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": mediaType,
        "Content-Disposition": `attachment; filename="${dataset.slug}.${extension}"`,
        "Content-Length": String(buffer.length),
        "X-Dataset-Format": format,
      },
    });
  },
  { scope: "datasets:download" }
);
