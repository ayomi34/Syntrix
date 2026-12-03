import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

// The roles the database accepts. "owner" is one of them because the
// platform itself sets it when a dataset is uploaded; it is not offered in
// the interface, because the uploader's credit is the platform's to give and
// not an editor's to assign.
const CONTRIBUTOR_ROLES = ["owner", "contributor", "curator", "maintainer"] as const;
type ContributorRole = (typeof CONTRIBUTOR_ROLES)[number];

/**
 * GET    /api/datasets/[id]/contributors → the people credited on a dataset
 * POST   /api/datasets/[id]/contributors → credit somebody
 * DELETE /api/datasets/[id]/contributors → remove a credit
 *
 * Attribution is real: the owner of a dataset names the people who worked on
 * it, and the dataset page shows their names. The upload owner is always
 * recorded as the "owner" row, so the credit list is complete.
 */
export async function GET(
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

  const { data: dataset } = await supabase
    .from("datasets")
    .select("id, title, uploaded_by, status")
    .eq("id", params.id)
    .maybeSingle();

  if (!dataset) {
    return NextResponse.json({ ok: false, message: "That dataset does not exist." }, { status: 404 });
  }

  const { data: rows } = await supabase
    .from("dataset_contributors")
    .select("profile_id, role, credited_name, created_at")
    .eq("dataset_id", params.id);

  const contributors = (rows ?? []) as {
    profile_id: string;
    role: string;
    credited_name: string | null;
    created_at: string;
  }[];

  const profileIds = contributors.map((row) => row.profile_id);
  const { data: profiles } = profileIds.length
    ? await supabase
        .from("profiles")
        .select("id, username, full_name, avatar_url")
        .in("id", profileIds)
    : { data: [] as { id: string; username: string; full_name: string | null; avatar_url: string | null }[] };

  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));

  return NextResponse.json({
    ok: true,
    contributors: contributors.map((row) => {
      const profile = profileById.get(row.profile_id);
      return {
        profile_id: row.profile_id,
        username: profile?.username ?? null,
        full_name: profile?.full_name ?? null,
        avatar_url: profile?.avatar_url ?? null,
        role: row.role,
        credited_name: row.credited_name,
        created_at: row.created_at,
      };
    }),
  });
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const limit = checkRateLimit(
    `contributor-add:${clientIp(request)}`,
    60,
    60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json({ ok: false, message: "Too many requests." }, { status: 429 });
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
      { ok: false, message: "Sign in to credit contributors." },
      { status: 401 }
    );
  }

  const { data: dataset } = await supabase
    .from("datasets")
    .select("id, title, uploaded_by")
    .eq("id", params.id)
    .maybeSingle();

  if (!dataset) {
    return NextResponse.json({ ok: false, message: "That dataset does not exist." }, { status: 404 });
  }

  const { data: viewerProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const isModerator = ["admin", "super_admin", "dataset_moderator"].includes(
    viewerProfile?.role ?? ""
  );

  if (dataset.uploaded_by !== user.id && !isModerator) {
    return NextResponse.json(
      {
        ok: false,
        message: "Only the person who uploaded this dataset can change its credits.",
      },
      { status: 403 }
    );
  }

  let body: { profile_id?: string; role?: string; credited_name?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }

  if (!body.profile_id) {
    return NextResponse.json({ ok: false, message: "A member id is required." }, { status: 400 });
  }

  const role = (CONTRIBUTOR_ROLES as readonly string[]).includes(body.role ?? "")
    ? (body.role as ContributorRole)
    : "contributor";
  const creditedName = (body.credited_name ?? "").trim() || null;

  // The uploader's credit belongs to the platform: it says who uploaded the
  // dataset, and it cannot be handed to somebody else or quietly demoted.
  if (role === "owner" && body.profile_id !== dataset.uploaded_by) {
    return NextResponse.json(
      {
        ok: false,
        message: "Only the person who uploaded this dataset can be credited as its owner.",
      },
      { status: 400 }
    );
  }
  if (body.profile_id === dataset.uploaded_by && role !== "owner") {
    return NextResponse.json(
      {
        ok: false,
        message: "The person who uploaded this dataset is credited as the owner.",
      },
      { status: 409 }
    );
  }

  // The person being credited has to exist.
  const { data: credited } = await supabase
    .from("profiles")
    .select("id, username, full_name")
    .eq("id", body.profile_id)
    .maybeSingle();

  if (!credited) {
    return NextResponse.json(
      { ok: false, message: "That member does not exist." },
      { status: 404 }
    );
  }

  const { error } = await supabase.from("dataset_contributors").upsert(
    {
      dataset_id: params.id,
      profile_id: body.profile_id,
      role,
      credited_name: creditedName,
    },
    { onConflict: "dataset_id,profile_id" }
  );

  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }

  await logAudit(
    supabase,
    user.id,
    "dataset.contributor_added",
    "datasets",
    params.id,
    { profile_id: body.profile_id, role }
  );

  return NextResponse.json({ ok: true });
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
      { ok: false, message: "Sign in to change credits." },
      { status: 401 }
    );
  }

  const { data: dataset } = await supabase
    .from("datasets")
    .select("id, title, uploaded_by")
    .eq("id", params.id)
    .maybeSingle();

  if (!dataset) {
    return NextResponse.json({ ok: false, message: "That dataset does not exist." }, { status: 404 });
  }

  const { data: viewerProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const isModerator = ["admin", "super_admin", "dataset_moderator"].includes(
    viewerProfile?.role ?? ""
  );

  if (dataset.uploaded_by !== user.id && !isModerator) {
    return NextResponse.json(
      {
        ok: false,
        message: "Only the person who uploaded this dataset can change its credits.",
      },
      { status: 403 }
    );
  }

  let body: { profile_id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }

  if (!body.profile_id) {
    return NextResponse.json({ ok: false, message: "A member id is required." }, { status: 400 });
  }

  if (body.profile_id === dataset.uploaded_by) {
    return NextResponse.json(
      {
        ok: false,
        message: "The person who uploaded the dataset keeps the owner credit.",
      },
      { status: 400 }
    );
  }

  const { error } = await supabase
    .from("dataset_contributors")
    .delete()
    .eq("dataset_id", params.id)
    .eq("profile_id", body.profile_id);

  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }

  await logAudit(
    supabase,
    user.id,
    "dataset.contributor_removed",
    "datasets",
    params.id,
    { profile_id: body.profile_id }
  );

  return NextResponse.json({ ok: true });
}
