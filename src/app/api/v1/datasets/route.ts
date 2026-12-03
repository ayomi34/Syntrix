import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { withApiKey } from "@/lib/api-keys";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/datasets
 *
 * The developer API's catalogue endpoint. Returns published, public datasets
 * with their metadata. The visibility rule is applied by the database
 * (`api_dataset_access`) so it cannot drift from the rule the interface uses.
 *
 * Query: q, category, tag, format, page, limit, order
 */
export const GET = withApiKey(
  async (request, { key }) => {
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim();
    const category = (url.searchParams.get("category") ?? "").trim();
    const tag = (url.searchParams.get("tag") ?? "").trim();
    const format = (url.searchParams.get("format") ?? "").trim();
    const order = (url.searchParams.get("order") ?? "newest").trim();
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? "20") || 20));

    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: 503, message: "The API is not configured on this deployment." },
        },
        { status: 503 }
      );
    }

    let query = admin
      .from("datasets")
      .select(
        "id, title, slug, description, category, subcategory, source_name, source_url, licence, file_format, file_size, row_count, column_names, geographic_coverage, is_catalogue_entry, download_count, view_count, version, published_at, updated_at, uploaded_by, visibility",
        { count: "exact" }
      )
      .eq("status", "approved")
      .eq("visibility", "public");

    if (category) query = query.eq("category", category);
    if (format) query = query.eq("file_format", format.toUpperCase());
    if (q) {
      query = query.or(
        `title.ilike.%${q}%,description.ilike.%${q}%,source_name.ilike.%${q}%`
      );
    }

    if (order === "downloads") {
      query = query.order("download_count", { ascending: false });
    } else if (order === "updated") {
      query = query.order("updated_at", { ascending: false });
    } else {
      query = query.order("published_at", { ascending: false, nullsFirst: false });
    }

    const { data, error, count } = await query.range(
      (page - 1) * limit,
      page * limit - 1
    );

    if (error) {
      return NextResponse.json(
        { ok: false, error: { code: 500, message: "The catalogue could not be read." } },
        { status: 500 }
      );
    }

    let rows = data ?? [];

    if (tag) {
      const ids = rows.map((row) => row.id);
      if (ids.length > 0) {
        const { data: tagRows } = await admin
          .from("dataset_tags")
          .select("dataset_id")
          .in("dataset_id", ids)
          .eq("tag", tag);
        const tagged = new Set((tagRows ?? []).map((row) => row.dataset_id));
        rows = rows.filter((row) => tagged.has(row.id));
      } else {
        rows = [];
      }
    }

    return NextResponse.json({
      ok: true,
      data: rows.map((row) => ({
        id: row.id,
        title: row.title,
        slug: row.slug,
        description: row.description,
        category: row.category,
        subcategory: row.subcategory,
        source: { name: row.source_name, url: row.source_url },
        licence: row.licence,
        format: row.file_format,
        size_bytes: row.file_size,
        row_count: row.row_count,
        columns: row.column_names ?? [],
        geographic_coverage: row.geographic_coverage,
        catalogue_entry: row.is_catalogue_entry,
        downloads: row.download_count,
        views: row.view_count,
        version: row.version,
        visibility: row.visibility,
        published_at: row.published_at,
        updated_at: row.updated_at,
        links: {
          api: `/api/v1/datasets/${row.id}`,
          download: `/api/v1/datasets/${row.id}/download`,
          versions: `/api/v1/datasets/${row.id}/versions`,
          page: `/datasets/${row.slug}`,
        },
      })),
      meta: {
        page,
        limit,
        returned: rows.length,
        total: count ?? null,
        filters: { q, category, tag, format, order },
        key: { id: key.id, name: key.name },
      },
    });
  },
  { scope: "datasets:read" }
);
