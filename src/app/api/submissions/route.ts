import { NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { computeScore, parsePredictionCsv, type MetricKey } from "@/lib/scoring";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";
import { metricDirection } from "@/lib/constants";

/**
 * SYNTRIX automated evaluation engine.
 *
 * POST /api/submissions  { competitionId, submissionId }
 *
 * Pipeline:
 *   1. Authenticate the submitter and verify the submission belongs to them.
 *   2. Validate the CSV (structure, ids, values) against the ground truth.
 *   3. Compute the competition's evaluation metric.
 *   4. Persist the score (service role) — the leaderboard updates automatically.
 *
 * The ground-truth file lives in the private `ground-truth` bucket, readable
 * only with the service-role key. User submissions live in the private
 * `submissions` bucket.
 */
export async function POST(request: Request) {
  const ip = clientIp(request);
  const limit = checkRateLimit(`score:${ip}`, 10, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many submissions. Try again later." },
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

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "Sign in to submit." },
      { status: 401 }
    );
  }

  let body: { competitionId?: string; submissionId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }
  const competitionId = body.competitionId ?? "";
  const submissionId = body.submissionId ?? "";
  if (!competitionId || !submissionId) {
    return NextResponse.json(
      { ok: false, message: "competitionId and submissionId are required." },
      { status: 400 }
    );
  }

  // Load the submission (RLS guarantees the caller owns it).
  const { data: submission, error: submissionError } = await supabase
    .from("submissions")
    .select("id, competition_id, profile_id, team_id, file_path, status, score, created_at")
    .eq("id", submissionId)
    .single();

  if (submissionError || !submission || submission.competition_id !== competitionId) {
    return NextResponse.json(
      { ok: false, message: "Submission not found." },
      { status: 404 }
    );
  }
  if (submission.profile_id !== user.id) {
    return NextResponse.json(
      { ok: false, message: "This submission belongs to another account." },
      { status: 403 }
    );
  }

  const { data: competition } = await supabase
    .from("competitions")
    .select("id, evaluation_metric, ground_truth_path, deadline, status, title")
    .eq("id", competitionId)
    .single();

  if (!competition) {
    return NextResponse.json(
      { ok: false, message: "Competition not found." },
      { status: 404 }
    );
  }

  // ─── The moment of scoring has rules of its own ─────────────────────────
  // An entry is checked when it is written, but the score is attached
  // later, and by then the competition may have been withdrawn, the entry
  // may have been made after the deadline, and the member who made it may
  // have withdrawn. The database checks all three again when the score is
  // attached; these checks give the member an honest answer instead of a
  // failed write.

  // A draft has not opened. An archived competition has been withdrawn:
  // its result stands as it is and is not rewritten.
  if (!["open", "closed", "judging"].includes(competition.status)) {
    return NextResponse.json(
      { ok: false, message: "This competition is not accepting scores." },
      { status: 409 }
    );
  }

  // The entry must have been made before the deadline.
  if (
    competition.deadline &&
    new Date(submission.created_at).getTime() > new Date(competition.deadline).getTime()
  ) {
    return NextResponse.json(
      { ok: false, message: "This entry was made after the deadline." },
      { status: 409 }
    );
  }

  // The member who made the entry must still be in the competition.
  const { data: registrations } = await supabase
    .from("competition_participants")
    .select("id, profile_id, team_id")
    .eq("competition_id", competitionId)
    .eq("profile_id", user.id);

  if (!registrations || registrations.length === 0) {
    // A member who entered through a team is registered through the team.
    const { data: membership } = submission.team_id
      ? await supabase
          .from("team_members")
          .select("team_id")
          .eq("team_id", submission.team_id)
          .eq("profile_id", user.id)
      : { data: [] };

    if (!membership || membership.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          message: submission.team_id
            ? "You are no longer a member of that team."
            : "You are no longer registered for this competition.",
        },
        { status: 409 }
      );
    }
  }

  const admin = createAdminClient();
  if (!admin) {
    // Honest fallback: the file is stored and validated, but scoring needs the
    // service-role key to read the ground truth. Surface the dependency.
    return NextResponse.json({
      ok: true,
      status: "queued",
      message:
        "Submission stored and queued. Automated scoring requires SUPABASE_SERVICE_ROLE_KEY to be configured on the server; an organiser can score it manually until then.",
    });
  }

  // Ground truth must exist before scoring.
  if (!competition.ground_truth_path) {
    await admin
      .from("submissions")
      .update({
        status: "pending_review",
        error_message:
          "Competition ground truth is not configured yet. The organiser must upload it before scoring.",
      })
      .eq("id", submissionId);
    return NextResponse.json({
      ok: true,
      status: "pending_review",
      message:
        "This competition has no ground truth configured yet. Your submission is safe and will be scored once the organiser uploads the reference file.",
    });
  }

  // Download the submission file and the ground truth.
  const submissionDownload = await admin.storage
    .from("submissions")
    .download(submission.file_path);
  const truthDownload = await admin.storage
    .from("ground-truth")
    .download(competition.ground_truth_path);

  if (submissionDownload.error || truthDownload.error) {
    await admin
      .from("submissions")
      .update({
        status: "failed",
        error_message: "Could not read the submission or reference file. Upload again and retry.",
      })
      .eq("id", submissionId);
    return NextResponse.json(
      { ok: false, message: "Could not read the submission or reference file." },
      { status: 500 }
    );
  }

  const submissionText = await submissionDownload.data.text();
  const truthText = await truthDownload.data.text();

  const predictions = parsePredictionCsv(submissionText, "prediction");
  const truth = parsePredictionCsv(truthText, "target");

  if (truth.errors.length > 0 || truth.values.length === 0) {
    await admin
      .from("submissions")
      .update({
        status: "failed",
        error_message: "The competition reference data is misconfigured. Contact the organiser.",
      })
      .eq("id", submissionId);
    return NextResponse.json(
      { ok: false, message: "The competition reference data is misconfigured." },
      { status: 500 }
    );
  }

  if (predictions.errors.length > 0) {
    const message = `Validation failed: ${predictions.errors.slice(0, 3).join(" ")}`;
    await admin
      .from("submissions")
      .update({ status: "failed", error_message: message })
      .eq("id", submissionId);
    return NextResponse.json({ ok: false, status: "failed", message }, { status: 422 });
  }

  // Align predictions to ground truth by id when both have ids.
  let yTrue = truth.values;
  let yPred = predictions.values;
  if (truth.ids.length > 0 && predictions.ids.length > 0) {
    const truthMap = new Map(truth.ids.map((id, i) => [id, truth.values[i]]));
    const alignedTrue: number[] = [];
    const alignedPred: number[] = [];
    const missing: string[] = [];
    for (const [id, value] of truthMap) {
      const predIndex = predictions.ids.indexOf(id);
      if (predIndex === -1) {
        missing.push(id);
        continue;
      }
      alignedTrue.push(value);
      alignedPred.push(predictions.values[predIndex]);
    }
    if (missing.length > 0) {
      const message = `Missing predictions for ${missing.length} row(s), e.g. id ${missing[0]}.`;
      await admin
        .from("submissions")
        .update({ status: "failed", error_message: message })
        .eq("id", submissionId);
      return NextResponse.json({ ok: false, status: "failed", message }, { status: 422 });
    }
    yTrue = alignedTrue;
    yPred = alignedPred;
  }

  let score: number;
  try {
    score = computeScore(competition.evaluation_metric as MetricKey, yTrue, yPred);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Scoring failed.";
    await admin
      .from("submissions")
      .update({ status: "failed", error_message: message })
      .eq("id", submissionId);
    return NextResponse.json({ ok: false, status: "failed", message }, { status: 422 });
  }

  if (!Number.isFinite(score)) {
    const message =
      "The metric produced a non finite value (check for zero denominators in the data).";
    await admin
      .from("submissions")
      .update({ status: "failed", error_message: message })
      .eq("id", submissionId);
    return NextResponse.json({ ok: false, status: "failed", message }, { status: 422 });
  }

  const rounded = Math.round(score * 1e6) / 1e6;
  const { error: updateError } = await admin
    .from("submissions")
    .update({
      status: "scored",
      score: rounded,
      error_message: null,
      scored_at: new Date().toISOString(),
    })
    .eq("id", submissionId);

  if (updateError) {
    return NextResponse.json(
      { ok: false, message: "Score computed but could not be saved. Contact support." },
      { status: 500 }
    );
  }

  await logAudit(admin, user.id, "submission.scored", "submission", submissionId, {
    competition_id: competitionId,
    metric: competition.evaluation_metric,
    score: rounded,
    rows: yTrue.length,
  });

  return NextResponse.json({
    ok: true,
    status: "scored",
    score: rounded,
    direction: metricDirection(competition.evaluation_metric),
    message: `Scored successfully on ${yTrue.length} rows.`,
  });
}
