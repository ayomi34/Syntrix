import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { withApiKey } from "@/lib/api-keys";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/datasets/:id/versions
 *
 * The version history of a dataset: every published file, its size, its row
 * count and the note that accompanied it. A specific version can be fetched
 * with `?version=3`.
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

    const url = new URL(request.url);
    const wanted = url.searchParams.get("version");

    const { data: versions, error } = await admin
      .from("dataset_versions")
      .select("id, version, file_size, row_count, change_note, published_at, created_at")
      .eq("dataset_id", params.id)
      .order("version", { ascending: false });

    if (error) {
      return NextResponse.json(
        { ok: false, error: { code: 500, message: "The versions could not be read." } },
        { status: 500 }
      );
    }

    if (wanted) {
      const version = (versions ?? []).find((row) => row.version === Number(wanted));
      if (!version) {
        return NextResponse.json(
          {
            ok: false,
            error: { code: 404, message: "That version does not exist." },
          },
          { status: 404 }
        );
      }
      return NextResponse.json({
        ok: true,
        data: {
          version: version.version,
          size_bytes: version.file_size,
          row_count: version.row_count,
          change_note: version.change_note,
          published_at: version.published_at,
          links: {
            download: `/api/v1/datasets/${params.id}/download?version=${version.version}`,
          },
        },
      });
    }

    return NextResponse.json({
      ok: true,
      data: (versions ?? []).map((version) => ({
        version: version.version,
        size_bytes: version.file_size,
        row_count: version.row_count,
        change_note: version.change_note,
        published_at: version.published_at,
      })),
      meta: { count: (versions ?? []).length, dataset_id: params.id },
    });
  },
  { scope: "datasets:read" }
);
