import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * POST   /api/account/collections/[id]/items   { dataset_id } → add
 * DELETE /api/account/collections/[id]/items   { dataset_id } → remove
 *
 * Membership of a collection. The database decides whether this member owns
 * the collection; the route only reports the outcome.
 */
export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const limit = checkRateLimit(
    `collection-item:${clientIp(request)}`,
    120,
    60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many requests." },
      { status: 429 }
    );
  }

  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "Supabase is not configured." },
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "Sign in to organise your datasets." },
      { status: 401 }
    );
  }

  let body: { dataset_id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }

  if (!body.dataset_id) {
    return NextResponse.json({ ok: false, message: "A dataset id is required." }, { status: 400 });
  }

  const { data: collection } = await supabase
    .from("dataset_collections")
    .select("id, profile_id, name")
    .eq("id", params.id)
    .maybeSingle();

  if (!collection) {
    return NextResponse.json(
      { ok: false, message: "That collection does not exist." },
      { status: 404 }
    );
  }
  if (collection.profile_id !== user.id) {
    return NextResponse.json(
      { ok: false, message: "That collection belongs to another member." },
      { status: 403 }
    );
  }

  // A dataset may only be collected once it is readable by the member.
  const { data: dataset } = await supabase
    .from("datasets")
    .select("id, title, status, visibility, uploaded_by")
    .eq("id", body.dataset_id)
    .maybeSingle();

  if (!dataset) {
    return NextResponse.json(
      { ok: false, message: "That dataset does not exist." },
      { status: 404 }
    );
  }

  const isOwner = dataset.uploaded_by === user.id;
  const isPublic =
    dataset.status === "approved" && dataset.visibility === "public";
  if (!isOwner && !isPublic) {
    return NextResponse.json(
      {
        ok: false,
        message: "That dataset is not published, so it cannot be collected.",
      },
      { status: 403 }
    );
  }

  const { error } = await supabase
    .from("dataset_collection_items")
    .upsert(
      { collection_id: params.id, dataset_id: body.dataset_id },
      { onConflict: "collection_id,dataset_id", ignoreDuplicates: true }
    );

  if (error) {
    return NextResponse.json(
      { ok: false, message: error.message },
      { status: 500 }
    );
  }

  await logAudit(
    supabase,
    user.id,
    "collection.dataset_added",
    "dataset_collections",
    params.id,
    { dataset_id: body.dataset_id, title: dataset.title }
  );

  return NextResponse.json({ ok: true, collection_id: params.id, dataset_id: body.dataset_id });
}

export async function DELETE(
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

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "Sign in to organise your datasets." },
      { status: 401 }
    );
  }

  let body: { dataset_id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }

  if (!body.dataset_id) {
    return NextResponse.json({ ok: false, message: "A dataset id is required." }, { status: 400 });
  }

  const { data: collection } = await supabase
    .from("dataset_collections")
    .select("id, profile_id")
    .eq("id", params.id)
    .maybeSingle();

  if (!collection) {
    return NextResponse.json(
      { ok: false, message: "That collection does not exist." },
      { status: 404 }
    );
  }
  if (collection.profile_id !== user.id) {
    return NextResponse.json(
      { ok: false, message: "That collection belongs to another member." },
      { status: 403 }
    );
  }

  const { error } = await supabase
    .from("dataset_collection_items")
    .delete()
    .eq("collection_id", params.id)
    .eq("dataset_id", body.dataset_id);

  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }

  await logAudit(
    supabase,
    user.id,
    "collection.dataset_removed",
    "dataset_collections",
    params.id,
    { dataset_id: body.dataset_id }
  );

  return NextResponse.json({ ok: true });
}
