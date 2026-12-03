import { NextResponse } from "next/server";
import { codingExerciseSchema } from "@/lib/validation";
import { authoriseCourse } from "@/lib/learning-server";

export const dynamic = "force-dynamic";

/**
 * Instructor-authored Python exercises.
 *
 * `tests` is a JSON array of `{ name, code }` pairs. Each `code` is a Python
 * expression evaluated in the learner's namespace after their code runs — it
 * must evaluate truthy to pass. Assertions run inside the isolated evaluation
 * service, never in the web application.
 */
export async function POST(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as Record<string, unknown> & {
    courseId?: string;
    lessonId?: string | null;
    tests?: { name?: string; code?: string }[];
  };
  const auth = await authoriseCourse(payload.courseId ?? null);
  if (auth.error) return auth.error;

  const parsed = codingExerciseSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Check the exercise." },
      { status: 400 }
    );
  }

  const tests = (payload.tests ?? [])
    .map((test, index) => ({
      name: (test.name ?? `Check ${index + 1}`).slice(0, 200),
      code: (test.code ?? "").slice(0, 4000),
    }))
    .filter((test) => test.code.trim().length > 0);

  const { data, error } = await auth.supabase
    .from("coding_exercises")
    .insert({
      course_id: payload.courseId,
      lesson_id: payload.lessonId || null,
      title: parsed.data.title,
      instructions: parsed.data.promptMd,
      starter_code: parsed.data.starterCode || "",
      solution_code: parsed.data.solutionCode || null,
      test_cases: tests,
      difficulty: parsed.data.difficulty,
      points: parsed.data.points,
      is_published: parsed.data.isPublished,
    })
    .select("id")
    .single();

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, exercise: data });
}

export async function PATCH(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as Record<string, unknown> & {
    id?: string;
    courseId?: string;
    lessonId?: string | null;
    tests?: { name?: string; code?: string }[];
  };
  const auth = await authoriseCourse(payload.courseId ?? null);
  if (auth.error) return auth.error;

  const parsed = codingExerciseSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Check the exercise." },
      { status: 400 }
    );
  }

  const tests = (payload.tests ?? [])
    .map((test, index) => ({
      name: (test.name ?? `Check ${index + 1}`).slice(0, 200),
      code: (test.code ?? "").slice(0, 4000),
    }))
    .filter((test) => test.code.trim().length > 0);

  const { error } = await auth.supabase
    .from("coding_exercises")
    .update({
      lesson_id: payload.lessonId || null,
      title: parsed.data.title,
      instructions: parsed.data.promptMd,
      starter_code: parsed.data.starterCode || "",
      solution_code: parsed.data.solutionCode || null,
      test_cases: tests,
      difficulty: parsed.data.difficulty,
      points: parsed.data.points,
      is_published: parsed.data.isPublished,
      updated_at: new Date().toISOString(),
    })
    .eq("id", payload.id!)
    .eq("course_id", payload.courseId!);

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as { id?: string; courseId?: string };
  const auth = await authoriseCourse(payload.courseId ?? null);
  if (auth.error) return auth.error;

  const { error } = await auth.supabase
    .from("coding_exercises")
    .delete()
    .eq("id", payload.id!)
    .eq("course_id", payload.courseId!);

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
