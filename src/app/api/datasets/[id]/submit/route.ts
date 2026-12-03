import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * POST /api/datasets/[id]/submit
 *
 * Moves a dataset from draft into the moderation queue.
 *
 * A draft is visible only to the person who uploaded it, so it never appears
 * in the public catalogue and never reaches the API. Submitting is the
 * explicit act that puts a dataset in front of moderators; the review itself
 * is recorded by `record_dataset_review` in the database.
 */
export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const limit = checkRateLimit(`dataset-submit:${clientIp(request)}`, 30, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many submissions. Try again later." },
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
      { ok: false, message: "Sign in to submit a dataset." },
      { status: 401 }
    );
  }

  const { data: dataset } = await supabase
    .from("datasets")
    .select("id, title, slug, status, uploaded_by")
    .eq("id", params.id)
    .maybeSingle();

  if (!dataset) {
    return NextResponse.json({ ok: false, message: "That dataset does not exist." }, { status: 404 });
  }
  if (dataset.uploaded_by !== user.id) {
    return NextResponse.json(
      { ok: false, message: "Only the person who uploaded this dataset can submit it." },
      { status: 403 }
    );
  }

  // The move into the moderation queue happens inside the database, in one
  // transaction, together with the audit entry.
  const { data: decision, error } = await supabase.rpc("submit_dataset_for_review", {
    target: params.id,
  });

  if (error) {
    const message = error.message ?? "The dataset could not be submitted.";
    const status = message.includes("already") ? 409 : 500;
    return NextResponse.json({ ok: false, message }, { status });
  }

  return NextResponse.json({
    ok: true,
    message: "Your dataset is with the moderators.",
    status: decision ?? "pending",
  });
}
