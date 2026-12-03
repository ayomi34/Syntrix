import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { reviewSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * Course reviews. A review requires an active enrolment — enforced both here
 * and by the `course_reviews_insert_own` RLS policy, so a crafted request
 * cannot review a course the member never joined. The database trigger then
 * refreshes `courses.average_rating` / `rating_count` from published rows.
 */
export async function POST(request: Request) {
  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, message: "Sign in to review a course." }, { status: 401 });

  const payload = (await request.json().catch(() => ({}))) as {
    courseId?: string;
    rating?: number;
    title?: string;
    body?: string;
  };

  const parsed = reviewSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Check the review." },
      { status: 400 }
    );
  }
  if (!payload.courseId) {
    return NextResponse.json({ ok: false, message: "courseId is required." }, { status: 400 });
  }

  const { data: enrollment } = await supabase
    .from("enrollments")
    .select("status")
    .eq("profile_id", user.id)
    .eq("course_id", payload.courseId)
    .maybeSingle();

  if (!enrollment || enrollment.status === "withdrawn") {
    return NextResponse.json(
      { ok: false, message: "Enrol in the course before reviewing it." },
      { status: 403 }
    );
  }

  const { data, error } = await supabase
    .from("course_reviews")
    .upsert(
      {
        course_id: payload.courseId,
        profile_id: user.id,
        rating: parsed.data.rating,
        title: parsed.data.title || null,
        body: parsed.data.body || null,
      },
      { onConflict: "course_id,profile_id" }
    )
    .select("id, rating, title, body, created_at, updated_at")
    .single();

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, review: data });
}

/**
 * PATCH /api/learning/reviews — moderation.
 * The course instructor or an administrator can hide a review from the public
 * page without deleting the learner's words; the unique row stays intact and
 * the rating trigger excludes hidden rows from the course average.
 */
export async function PATCH(request: Request) {
  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { reviewId?: string; isHidden?: boolean };
  if (!body.reviewId || typeof body.isHidden !== "boolean") {
    return NextResponse.json(
      { ok: false, message: "reviewId and isHidden are required." },
      { status: 400 }
    );
  }

  // RLS allows the author, the course instructor and administrators; anyone
  // else updates zero rows and this reports that plainly.
  const { data, error } = await supabase
    .from("course_reviews")
    .update({ is_hidden: body.isHidden })
    .eq("id", body.reviewId)
    .select("id, is_hidden")
    .maybeSingle();

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  if (!data) {
    return NextResponse.json(
      { ok: false, message: "You can only moderate reviews on courses you teach." },
      { status: 403 }
    );
  }

  return NextResponse.json({ ok: true, review: data });
}

export async function DELETE(request: Request) {
  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { reviewId?: string };
  if (!body.reviewId) {
    return NextResponse.json({ ok: false, message: "reviewId is required." }, { status: 400 });
  }

  // RLS allows the author or an administrator; moderators hide rather than delete.
  const { error } = await supabase.from("course_reviews").delete().eq("id", body.reviewId);
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
