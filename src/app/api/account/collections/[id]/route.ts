import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * PATCH  /api/account/collections/[id]  { name?, description?, visibility? }
 * DELETE /api/account/collections/[id]
 *
 * Renaming, re-describing, publishing or deleting a collection.
 */
export async function PATCH(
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
      { ok: false, message: "Sign in to manage your collections." },
      { status: 401 }
    );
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

  let body: { name?: string; description?: string; visibility?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string") {
    const name = body.name.trim();
    if (name.length < 1 || name.length > 80) {
      return NextResponse.json(
        { ok: false, message: "Give the collection a name of 1 to 80 characters." },
        { status: 400 }
      );
    }
    patch.name = name;
  }
  if (typeof body.description === "string") {
    patch.description = body.description.trim() || null;
  }
  if (typeof body.visibility === "string") {
    patch.visibility = body.visibility === "public" ? "public" : "private";
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json(
      { ok: false, message: "Nothing to change." },
      { status: 400 }
    );
  }

  const { data: updated, error } = await supabase
    .from("dataset_collections")
    .update(patch)
    .eq("id", params.id)
    .select("id, name, slug, description, visibility, created_at")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }

  await logAudit(supabase, user.id, "collection.updated", "dataset_collections", params.id, patch);

  return NextResponse.json({ ok: true, collection: updated });
}

export async function DELETE(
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

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "Sign in to manage your collections." },
      { status: 401 }
    );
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

  const { error } = await supabase
    .from("dataset_collections")
    .delete()
    .eq("id", params.id);

  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }

  await logAudit(
    supabase,
    user.id,
    "collection.deleted",
    "dataset_collections",
    params.id,
    { name: collection.name }
  );

  return NextResponse.json({ ok: true });
}
