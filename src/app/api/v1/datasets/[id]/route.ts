import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { withApiKey } from "@/lib/api-keys";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/datasets/:id
 *
 * The full metadata record for one dataset. Access is decided by
 * `api_dataset_access` in the database: published and public datasets are
 * open, and a key's owner may also read their own unpublished work.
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

    const { data: dataset, error } = await admin
      .from("datasets")
      .select(
        "id, title, slug, description, category, subcategory, source_name, source_url, licence, collection_methodology, geographic_coverage, data_quality, documentation_url, file_format, file_size, row_count, column_names, coverage_start, coverage_end, is_catalogue_entry, download_count, view_count, version, visibility, status, published_at, created_at, updated_at, uploaded_by, organisation_id, publisher"
      )
      .eq("id", params.id)
      .maybeSingle();

    if (error || !dataset) {
      return NextResponse.json(
        { ok: false, error: { code: 404, message: "No dataset with that identifier." } },
        { status: 404 }
      );
    }

    const [{ data: tags }, { data: versions }, { data: contributors }] = await Promise.all([
      admin.from("dataset_tags").select("tag").eq("dataset_id", dataset.id).order("tag"),
      admin
        .from("dataset_versions")
        .select("id, version, file_size, row_count, change_note, published_at")
        .eq("dataset_id", dataset.id)
        .order("version", { ascending: false }),
      admin
        .from("dataset_contributors")
        .select("role, credited_name, profiles(username, full_name)")
        .eq("dataset_id", dataset.id),
    ]);

    const uploader = (contributors ?? []).find((row) => row.role === "owner");
    const people = (contributors ?? []) as unknown as {
      role: string;
      credited_name: string | null;
      profiles: { username: string; full_name: string | null } | null;
    }[];

    return NextResponse.json({
      ok: true,
      data: {
        id: dataset.id,
        title: dataset.title,
        slug: dataset.slug,
        description: dataset.description,
        category: dataset.category,
        subcategory: dataset.subcategory,
        source: {
          name: dataset.source_name,
          url: dataset.source_url,
          publisher: dataset.publisher,
          organisation_id: dataset.organisation_id,
        },
        licence: dataset.licence,
        methodology: dataset.collection_methodology,
        data_quality: dataset.data_quality,
        documentation_url: dataset.documentation_url,
        geographic_coverage: dataset.geographic_coverage,
        coverage: { start: dataset.coverage_start, end: dataset.coverage_end },
        format: dataset.file_format,
        size_bytes: dataset.file_size,
        row_count: dataset.row_count,
        columns: dataset.column_names ?? [],
        tags: (tags ?? []).map((row) => row.tag),
        catalogue_entry: dataset.is_catalogue_entry,
        visibility: dataset.visibility,
        status: dataset.status,
        version: dataset.version,
        downloads: dataset.download_count,
        views: dataset.view_count,
        published_at: dataset.published_at,
        updated_at: dataset.updated_at,
        contributors: people.map((person) => ({
          username: person.profiles?.username ?? null,
          full_name: person.profiles?.full_name ?? null,
          credited_name: person.credited_name,
          role: person.role,
        })),
        owner: uploader ? "owner" : null,
        versions: (versions ?? []).map((version) => ({
          version: version.version,
          size_bytes: version.file_size,
          row_count: version.row_count,
          change_note: version.change_note,
          published_at: version.published_at,
        })),
        links: {
          api: `/api/v1/datasets/${dataset.id}`,
          download: `/api/v1/datasets/${dataset.id}/download`,
          versions: `/api/v1/datasets/${dataset.id}/versions`,
          page: `/datasets/${dataset.slug}`,
        },
      },
    });
  },
  { scope: "datasets:read" }
);
