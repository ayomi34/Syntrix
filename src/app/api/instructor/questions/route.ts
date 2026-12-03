import { NextResponse } from "next/server";
import { questionSchema } from "@/lib/validation";
import { authoriseCourse } from "@/lib/learning-server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Shared lookup: which course owns this quiz? */
async function quizCourse(quizId: string | null) {
  if (!quizId) {
    return { error: NextResponse.json({ ok: false, message: "quizId is required." }, { status: 400 }) };
  }
  const supabase = createClient();
  if (!supabase) {
    return { error: NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 }) };
  }
  const { data } = await supabase.from("quizzes").select("course_id").eq("id", quizId).maybeSingle();
  if (!data) {
    return { error: NextResponse.json({ ok: false, message: "Assessment not found." }, { status: 404 }) };
  }
  return authoriseCourse(data.course_id);
}

/**
 * POST /api/instructor/questions — append a question to an assessment.
 * The answer key lives only in the database: learners never receive
 * `correct_index`, `correct_indices` or `expected_answer`.
 */
export async function POST(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as Record<string, unknown> & { quizId?: string };
  const auth = await quizCourse(payload.quizId ?? null);
  if (auth.error) return auth.error;

  const parsed = questionSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Check the question." },
      { status: 400 }
    );
  }
  const input = parsed.data;

  const { data: existing } = await auth.supabase
    .from("quiz_questions")
    .select("position")
    .eq("quiz_id", payload.quizId!)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const options =
    input.questionType === "true_false"
      ? ["True", "False"]
      : input.questionType === "short_answer"
        ? []
        : (input.options ?? []).map((option) => option.trim()).filter(Boolean);

  const { data, error } = await auth.supabase
    .from("quiz_questions")
    .insert({
      quiz_id: payload.quizId,
      prompt: input.prompt,
      question_type: input.questionType,
      options,
      correct_index:
        input.questionType === "multiple_choice" || input.questionType === "short_answer"
          ? -1
          : (input.correctIndex ?? -1),
      correct_indices:
        input.questionType === "multiple_choice" ? [...new Set(input.correctIndices ?? [])].sort((a, b) => a - b) : [],
      expected_answer: input.questionType === "short_answer" ? (input.expectedAnswer ?? "").trim() : null,
      explanation: input.explanation || null,
      points: input.points,
      position: (existing?.position ?? -1) + 1,
    })
    .select("id")
    .single();

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, question: data });
}

/** PATCH /api/instructor/questions — edit an existing question. */
export async function PATCH(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as Record<string, unknown> & {
    id?: string;
    quizId?: string;
  };
  const auth = await quizCourse(payload.quizId ?? null);
  if (auth.error) return auth.error;

  const parsed = questionSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Check the question." },
      { status: 400 }
    );
  }
  const input = parsed.data;

  const options =
    input.questionType === "true_false"
      ? ["True", "False"]
      : input.questionType === "short_answer"
        ? []
        : (input.options ?? []).map((option) => option.trim()).filter(Boolean);

  const { error } = await auth.supabase
    .from("quiz_questions")
    .update({
      prompt: input.prompt,
      question_type: input.questionType,
      options,
      correct_index:
        input.questionType === "multiple_choice" || input.questionType === "short_answer"
          ? -1
          : (input.correctIndex ?? -1),
      correct_indices:
        input.questionType === "multiple_choice" ? [...new Set(input.correctIndices ?? [])].sort((a, b) => a - b) : [],
      expected_answer: input.questionType === "short_answer" ? (input.expectedAnswer ?? "").trim() : null,
      explanation: input.explanation || null,
      points: input.points,
    })
    .eq("id", payload.id!)
    .eq("quiz_id", payload.quizId!);

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

/** DELETE /api/instructor/questions */
export async function DELETE(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as { id?: string; quizId?: string };
  const auth = await quizCourse(payload.quizId ?? null);
  if (auth.error) return auth.error;

  const { error } = await auth.supabase
    .from("quiz_questions")
    .delete()
    .eq("id", payload.id!)
    .eq("quiz_id", payload.quizId!);

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
