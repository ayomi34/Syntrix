import { NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { parseCsv } from "@/lib/analysis";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Rows returned to the Playground in one request. */
const MAX_ROWS = 5000;

/**
 * GET /api/playground/dataset?id=<uuid>
 *
 * The rows behind a dataset, for the Dataset Playground and the AI Lab's
 * deterministic statistics. The file is read on the server with the service
 * role and only the parsed rows are returned — the file itself never leaves
 * Storage directly.
 *
 * A catalogue entry has no file of its own and answers with an explanation
 * rather than an empty table.
 */
export async function GET(request: Request) {
  const limit = checkRateLimit(`playground:${clientIp(request)}`, 30, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many requests. Slow down a moment." },
      { status: 429 }
    );
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ ok: false, message: "A dataset id is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, message: "Supabase is not configured." },
      { status: 503 }
    );
  }

  const supabase = createClient();
  let viewerId: string | null = null;
  if (supabase) {
    const { data: userData } = await supabase.auth.getUser().catch(() => ({
      data: { user: null },
    }));
    viewerId = userData?.user?.id ?? null;
  }

  const { data: allowed } = await admin.rpc("api_dataset_access", {
    target: id,
    requester: viewerId,
  });
  if (!allowed) {
    return NextResponse.json(
      { ok: false, message: "That dataset is not available." },
      { status: 404 }
    );
  }

  const { data: dataset } = await admin
    .from("datasets")
    .select("id, title, file_path, file_format, is_catalogue_entry, source_url, source_name, row_count")
    .eq("id", id)
    .maybeSingle();

  if (!dataset) {
    return NextResponse.json({ ok: false, message: "That dataset is not available." }, { status: 404 });
  }

  if (!dataset.file_path) {
    return NextResponse.json({
      ok: true,
      kind: "catalogue_entry",
      title: dataset.title,
      message:
        "This dataset is published by the source organisation rather than hosted on SYNTRIX, so there is no file to open here. Upload your own CSV to the Playground, or open any dataset that was uploaded to SYNTRIX.",
      source_url: dataset.source_url ?? null,
      source_name: dataset.source_name,
      headers: [],
      rows: [],
    });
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
  const format = (dataset.file_format ?? "csv").toLowerCase();

  let table: { headers: string[]; rows: Record<string, string | number | boolean | null>[] };
  if (format === "json") {
    const parsed = JSON.parse(raw);
    const records = Array.isArray(parsed) ? parsed : [parsed];
    const headers = [
      ...new Set(records.flatMap((record) => Object.keys(record ?? {}))),
    ];
    table = {
      headers,
      rows: records.map((record) => {
        const row: Record<string, string | number | boolean | null> = {};
        for (const header of headers) {
          const value = record?.[header];
          row[header] =
            value === null || value === undefined
              ? null
              : typeof value === "object"
                ? JSON.stringify(value)
                : (value as string | number | boolean);
        }
        return row;
      }),
    };
  } else {
    table = parseCsv(raw) as typeof table;
  }

  const truncated = table.rows.length > MAX_ROWS;

  return NextResponse.json({
    ok: true,
    kind: "file",
    title: dataset.title,
    datasetId: dataset.id,
    headers: table.headers,
    rows: table.rows.slice(0, MAX_ROWS),
    totalRows: dataset.row_count ?? table.rows.length,
    truncated,
    limit: MAX_ROWS,
  });
}
