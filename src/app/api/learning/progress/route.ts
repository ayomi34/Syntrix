import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * POST /api/learning/progress
 *   { lessonId, completed: true }  → mark a lesson complete
 *   { lessonId, completed: false } → reopen it
 *   { lessonId, touch: true }      → record access only (resume point)
 *
 * The `lesson_progress` trigger recomputes the enrolment percentage and the
 * completion timestamp inside the database, so two tabs can never drift apart.
 * The browser never writes `enrollments.progress_pct` directly.
 */
export async function POST(request: Request) {
  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, message: "Sign in to track progress." }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as {
    lessonId?: string;
    completed?: boolean;
    touch?: boolean;
  };
  if (!body.lessonId) {
    return NextResponse.json({ ok: false, message: "lessonId is required." }, { status: 400 });
  }

  if (body.touch) {
    const { error } = await supabase.rpc("record_lesson_access", { target_lesson: body.lessonId });
    if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (body.completed) {
    const { error } = await supabase.from("lesson_progress").upsert(
      {
        profile_id: user.id,
        lesson_id: body.lessonId,
        completed_at: new Date().toISOString(),
        last_accessed_at: new Date().toISOString(),
      },
      { onConflict: "profile_id,lesson_id" }
    );
    if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  } else {
    const { error } = await supabase.from("lesson_progress").upsert(
      {
        profile_id: user.id,
        lesson_id: body.lessonId,
        completed_at: null,
        last_accessed_at: new Date().toISOString(),
      },
      { onConflict: "profile_id,lesson_id" }
    );
    if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  }

  // Read back the authoritative state after the trigger has run.
  const { data: lesson } = await supabase
    .from("lessons")
    .select("module_id, modules!inner(course_id)")
    .eq("id", body.lessonId)
    .maybeSingle();

  const courseId = (lesson as unknown as { modules?: { course_id?: string } } | null)?.modules?.course_id;
  let enrollment: { progress_pct: number; completed_at: string | null } | null = null;
  if (courseId) {
    const { data } = await supabase
      .from("enrollments")
      .select("progress_pct, completed_at")
      .eq("profile_id", user.id)
      .eq("course_id", courseId)
      .maybeSingle();
    enrollment = data;
  }

  return NextResponse.json({ ok: true, enrollment });
}
