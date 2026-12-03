import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * POST   /api/learning/enroll  { courseId }  → enrol the signed-in member
 * DELETE /api/learning/enroll  { courseId }  → withdraw from a course
 *
 * Enrolment goes through the `enroll_in_course` database function, which
 * re-checks publication state, blocks duplicate rows and stamps the enrolment
 * timestamp. Withdrawal flips the row to `withdrawn`; progress rows are kept so
 * a returning learner picks up exactly where they stopped.
 */
export async function POST(request: Request) {
  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, message: "Sign in to enrol." }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { courseId?: string };
  if (!body.courseId) {
    return NextResponse.json({ ok: false, message: "courseId is required." }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("enroll_in_course", { target_course: body.courseId });
  if (error) {
    const friendly = error.message.includes("already enrolled")
      ? "You are already enrolled in this course."
      : error.message;
    return NextResponse.json({ ok: false, message: friendly }, { status: 400 });
  }

  return NextResponse.json({ ok: true, enrollment: Array.isArray(data) ? data[0] : data });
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

  const body = (await request.json().catch(() => ({}))) as { courseId?: string };
  if (!body.courseId) {
    return NextResponse.json({ ok: false, message: "courseId is required." }, { status: 400 });
  }

  // A certificate is proof of a real pass; withdrawing must not erase it, so
  // only the enrolment status changes.
  const { error } = await supabase
    .from("enrollments")
    .update({ status: "withdrawn" })
    .eq("profile_id", user.id)
    .eq("course_id", body.courseId);

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
