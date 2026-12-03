import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";
import { slugify } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * GET  /api/account/collections → the member's collections with their items
 * POST /api/account/collections → create a collection
 *
 * A collection is a named group of datasets on the member's own account:
 * "Nigeria health indicators", "Thesis sources", "Competition datasets".
 * Row-level security in the database keeps one member's collections out of
 * another member's reach, so this route never has to filter by hand.
 */
export async function GET() {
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
      { ok: false, message: "Sign in to see your collections." },
      { status: 401 }
    );
  }

  const { data: collections, error } = await supabase
    .from("dataset_collections")
    .select("id, name, slug, description, visibility, created_at")
    .eq("profile_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { ok: false, message: error.message },
      { status: 500 }
    );
  }

  const ids = (collections ?? []).map((collection) => collection.id);
  const { data: items } = ids.length
    ? await supabase
        .from("dataset_collection_items")
        .select("collection_id, dataset_id, added_at")
        .in("collection_id", ids)
    : { data: [] as { collection_id: string; dataset_id: string; added_at: string }[] };

  const datasetIds = [
    ...new Set((items ?? []).map((item) => item.dataset_id)),
  ];
  const { data: datasets } = datasetIds.length
    ? await supabase
        .from("datasets")
        .select("id, title, slug, source_name, file_format, status, visibility")
        .in("id", datasetIds)
    : { data: [] as { id: string; title: string; slug: string; source_name: string; file_format: string | null; status: string; visibility: string }[] };

  const datasetById = new Map((datasets ?? []).map((dataset) => [dataset.id, dataset]));

  return NextResponse.json({
    ok: true,
    collections: (collections ?? []).map((collection) => {
      const own = (items ?? []).filter((item) => item.collection_id === collection.id);
      return {
        id: collection.id,
        name: collection.name,
        slug: collection.slug,
        description: collection.description,
        visibility: collection.visibility,
        created_at: collection.created_at,
        count: own.length,
        datasets: own
          .map((item) => {
            const dataset = datasetById.get(item.dataset_id);
            return dataset
              ? {
                  id: dataset.id,
                  title: dataset.title,
                  slug: dataset.slug,
                  source_name: dataset.source_name,
                  file_format: dataset.file_format,
                  status: dataset.status,
                  added_at: item.added_at,
                }
              : null;
          })
          .filter((item): item is NonNullable<typeof item> => item !== null),
      };
    }),
  });
}

export async function POST(request: Request) {
  const limit = checkRateLimit(`collection-create:${clientIp(request)}`, 20, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many collections created. Try again later." },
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
      { ok: false, message: "Sign in to create a collection." },
      { status: 401 }
    );
  }

  let body: { name?: string; description?: string; visibility?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }

  const name = (body.name ?? "").trim();
  if (name.length < 1 || name.length > 80) {
    return NextResponse.json(
      { ok: false, message: "Give the collection a name of 1 to 80 characters." },
      { status: 400 }
    );
  }

  const visibility = body.visibility === "public" ? "public" : "private";
  const description = (body.description ?? "").trim() || null;

  // The slug has to be unique per member; a numeric suffix keeps it so.
  const base = slugify(name) || "collection";
  let slug = base;
  for (let attempt = 1; attempt < 25; attempt++) {
    const { data: clash } = await supabase
      .from("dataset_collections")
      .select("id")
      .eq("profile_id", user.id)
      .eq("slug", slug)
      .maybeSingle();
    if (!clash) break;
    slug = `${base}-${attempt + 1}`;
  }

  const { data: collection, error } = await supabase
    .from("dataset_collections")
    .insert({
      profile_id: user.id,
      name,
      slug,
      description,
      visibility,
    })
    .select("id, name, slug, description, visibility, created_at")
    .single();

  if (error || !collection) {
    return NextResponse.json(
      { ok: false, message: error?.message ?? "The collection could not be created." },
      { status: 500 }
    );
  }

  await logAudit(supabase, user.id, "collection.created", "dataset_collections", collection.id, {
    name,
    visibility,
  });

  return NextResponse.json({ ok: true, collection });
}
