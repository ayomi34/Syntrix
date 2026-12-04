import { NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";
import { parsePredictionCsv } from "@/lib/scoring";

/**
 * POST /api/competitions/:id/ground-truth
 *
 * Uploads the reference (ground truth) file for a competition. Only the
 * competition organiser or an administrator may do this. The file is written
 * to the private `ground-truth` bucket via the service role — no user session
 * can ever read it back.
 *
 * Requires SUPABASE_SERVICE_ROLE_KEY.
 */
export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const limit = checkRateLimit(`ground-truth:${clientIp(request)}`, 10, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many requests. Try again later." },
      { status: 429 }
    );
  }

  const supabase = createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Ground truth upload requires SUPABASE_SERVICE_ROLE_KEY on the server. Configure it to enable secure scoring.",
      },
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const { data: competition } = await supabase
    .from("competitions")
    .select("id, organiser_id, title")
    .eq("id", params.id)
    .single();

  if (!competition) {
    return NextResponse.json(
      { ok: false, message: "Competition not found." },
      { status: 404 }
    );
  }

  const isAdmin = ["admin", "super_admin"].includes(profile?.role ?? "");
  if (competition.organiser_id !== user.id && !isAdmin) {
    return NextResponse.json(
      { ok: false, message: "Only the competition organiser or an administrator can do this." },
      { status: 403 }
    );
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, message: "Attach a CSV file." },
      { status: 400 }
    );
  }
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return NextResponse.json(
      { ok: false, message: "Ground truth must be a CSV file (columns: id, target)." },
      { status: 400 }
    );
  }
  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json(
      { ok: false, message: "File exceeds the 10 MB limit." },
      { status: 400 }
    );
  }

  // Validate the reference file structure before storing it.
  const text = await file.text();
  const parsed = parsePredictionCsv(text, "target");
  if (parsed.values.length === 0 || parsed.errors.length > 0) {
    return NextResponse.json(
      {
        ok: false,
        message: `Invalid reference file. It needs columns "id" and "target" with numeric values. ${parsed.errors[0] ?? ""}`,
      },
      { status: 422 }
    );
  }

  const path = `${params.id}/ground-truth.csv`;
  const { error: uploadError } = await admin.storage
    .from("ground-truth")
    .upload(path, text, { contentType: "text/csv", upsert: true });

  if (uploadError) {
    return NextResponse.json(
      { ok: false, message: `Upload failed: ${uploadError.message}` },
      { status: 500 }
    );
  }

  const { error: updateError } = await admin
    .from("competitions")
    .update({ ground_truth_path: path })
    .eq("id", params.id);

  if (updateError) {
    return NextResponse.json(
      { ok: false, message: "File stored but could not be linked to the competition." },
      { status: 500 }
    );
  }

  await logAudit(admin, user.id, "competition.ground_truth_uploaded", "competition", params.id, {
    rows: parsed.values.length,
  });

  return NextResponse.json({
    ok: true,
    message: `Ground truth uploaded and validated (${parsed.values.length} rows). Future submissions will be scored automatically.`,
  });
}
