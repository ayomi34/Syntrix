import { NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

/**
 * GET /api/datasets/:id/download
 *
 * Serves a dataset file and records the download.
 *
 * The count is incremented here, on the server, and only once a usable file
 * URL is in hand — never from the browser. A member therefore cannot inflate
 * the download counter by calling a database function directly, a request
 * that cannot produce a file does not move the number, and the count on the
 * dataset page reflects real downloads.
 *
 * Catalogue entries have no file of their own; they point at the publisher's
 * own page, so there is nothing to serve and nothing to count.
 */
export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const limit = checkRateLimit(`dataset-download:${clientIp(request)}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many downloads. Try again in a moment." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "Supabase is not configured." },
      { status: 503 }
    );
  }

  const { data: dataset, error } = await supabase
    .from("datasets")
    .select("id, title, status, file_path, file_url, uploaded_by")
    .eq("id", params.id)
    .single();

  if (error || !dataset) {
    return NextResponse.json({ ok: false, message: "Dataset not found." }, { status: 404 });
  }

  // Only an approved dataset may be downloaded by the public. The owner and
  // moderators can always fetch their own pending work.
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

  if (!dataset.file_path && !dataset.file_url) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "This is a catalogue entry. The data is published by the source organisation, not hosted on SYNTRIX.",
      },
      { status: 404 }
    );
  }

  // A file stored on SYNTRIX is served through a short-lived signed URL so
  // the bucket does not have to be world-readable. A catalogue entry falls
  // back to the publisher's page.
  const admin = createAdminClient();
  let url: string | null = null;
  let expiresInSeconds = 60;
  let external = false;

  if (dataset.file_path && admin) {
    const { data: signed, error: signError } = await admin.storage
      .from("datasets")
      .createSignedUrl(dataset.file_path, 60);
    if (!signError && signed?.signedUrl) {
      url = signed.signedUrl;
    }
  }

  if (!url && dataset.file_url) {
    url = dataset.file_url;
    external = true;
  }

  if (!url) {
    return NextResponse.json(
      { ok: false, message: "The file could not be served right now." },
      { status: 500 }
    );
  }

  // Count the download server-side, once, and only now that a usable file
  // URL is in hand. A request that fails to produce one is not a download
  // and must not move the counter.
  if (admin) {
    await admin.rpc("record_dataset_download", { dataset_id: dataset.id });
  }

  return NextResponse.json(
    external
      ? { ok: true, url, external: true }
      : { ok: true, url, expiresInSeconds }
  );
}
