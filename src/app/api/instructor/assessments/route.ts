import { NextResponse } from "next/server";
import { quizSchema } from "@/lib/validation";
import { authoriseCourse } from "@/lib/learning-server";

export const dynamic = "force-dynamic";

/**
 * POST   /api/instructor/assessments  → create or update the course assessment
 * DELETE /api/instructor/assessments  → remove it (refused once attempted)
 *
 * Each course has exactly one final assessment, matching the `unique(course_id)`
 * constraint in the schema, and certificate issuance depends on passing it.
 */
export async function POST(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as Record<string, unknown> & {
    courseId?: string;
  };
  const auth = await authoriseCourse(payload.courseId ?? null);
  if (auth.error) return auth.error;

  const parsed = quizSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Check the assessment." },
      { status: 400 }
    );
  }

  const values = {
    course_id: payload.courseId,
    title: parsed.data.title,
    instructions: parsed.data.instructions || null,
    pass_pct: parsed.data.passPct,
    max_attempts: parsed.data.maxAttempts,
    time_limit_minutes: parsed.data.timeLimitMinutes || null,
    is_published: parsed.data.isPublished,
  };

  const { data, error } = await auth.supabase
    .from("quizzes")
    .upsert(values, { onConflict: "course_id" })
    .select("id, title")
    .single();

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, quiz: data });
}

export async function DELETE(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as { courseId?: string };
  const auth = await authoriseCourse(payload.courseId ?? null);
  if (auth.error) return auth.error;

  const { count } = await auth.supabase
    .from("quiz_attempts")
    .select("id", { count: "exact", head: true })
    .eq("course_id", payload.courseId!);

  if ((count ?? 0) > 0) {
    return NextResponse.json(
      { ok: false, message: "Students have already attempted this assessment. Unpublish it instead." },
      { status: 400 }
    );
  }

  const { error } = await auth.supabase.from("quizzes").delete().eq("course_id", payload.courseId!);
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
