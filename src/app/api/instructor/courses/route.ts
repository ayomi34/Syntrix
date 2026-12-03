import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { canTeach, isAdmin } from "@/lib/auth";
import { courseSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";
import { getSessionContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Load the caller and confirm they may manage this course. */
async function authorise(courseId: string) {
  const session = await getSessionContext();
  if (!session) {
    return { error: NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 }) };
  }
  if (!canTeach(session.profile)) {
    return { error: NextResponse.json({ ok: false, message: "Instructor access required." }, { status: 403 }) };
  }
  const supabase = createClient();
  if (!supabase) {
    return { error: NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 }) };
  }
  const { data: course } = await supabase
    .from("courses")
    .select("id, title, slug, instructor_id")
    .eq("id", courseId)
    .maybeSingle();

  if (!course) {
    return { error: NextResponse.json({ ok: false, message: "Course not found." }, { status: 404 }) };
  }
  if (course.instructor_id !== session.user.id && !isAdmin(session.profile)) {
    return { error: NextResponse.json({ ok: false, message: "You can only manage your own courses." }, { status: 403 }) };
  }
  return { session, supabase, course };
}

/** POST /api/instructor/courses — create a course (draft by default). */
export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
  if (!canTeach(session.profile)) {
    return NextResponse.json({ ok: false, message: "Instructor access required." }, { status: 403 });
  }
  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 });
  }

  const payload = await request.json().catch(() => ({}));
  const parsed = courseSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Check the course details." },
      { status: 400 }
    );
  }
  const input = parsed.data;

  const instructorId =
    isAdmin(session.profile) && input.instructorId ? input.instructorId : session.user.id;

  const { data, error } = await supabase
    .from("courses")
    .insert({
      title: input.title,
      slug: input.slug,
      description: input.description,
      category: input.category,
      level: input.level,
      duration_hours: input.durationHours,
      estimated_minutes: input.estimatedMinutes,
      thumbnail_url: input.thumbnailUrl || null,
      learning_objectives: input.learningObjectives ?? [],
      tags: input.tags ?? [],
      visibility: input.visibility,
      is_published: input.isPublished,
      instructor_id: instructorId,
    })
    .select("id, slug, title")
    .single();

  if (error) {
    const message = error.code === "23505" ? "That slug is already in use. Choose another." : error.message;
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }

  await logAudit(supabase, session.user.id, "course.create", "course", data.id, {
    title: data.title,
    published: input.isPublished,
  });

  return NextResponse.json({ ok: true, course: data });
}

/** PATCH /api/instructor/courses — update a course the caller owns. */
export async function PATCH(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as { id?: string };
  if (!payload.id) {
    return NextResponse.json({ ok: false, message: "id is required." }, { status: 400 });
  }

  const auth = await authorise(payload.id);
  if (auth.error) return auth.error;

  const parsed = courseSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Check the course details." },
      { status: 400 }
    );
  }
  const input = parsed.data;

  const update: Record<string, unknown> = {
    title: input.title,
    slug: input.slug,
    description: input.description,
    category: input.category,
    level: input.level,
    duration_hours: input.durationHours,
    estimated_minutes: input.estimatedMinutes,
    thumbnail_url: input.thumbnailUrl || null,
    learning_objectives: input.learningObjectives ?? [],
    tags: input.tags ?? [],
    visibility: input.visibility,
    is_published: input.isPublished,
  };
  if (isAdmin(auth.session!.profile) && input.instructorId) {
    update.instructor_id = input.instructorId;
  }

  const { error } = await auth.supabase!
    .from("courses")
    .update(update)
    .eq("id", payload.id);

  if (error) {
    const message = error.code === "23505" ? "That slug is already in use. Choose another." : error.message;
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }

  await logAudit(auth.supabase!, auth.session!.user.id, "course.update", "course", payload.id, {
    title: input.title,
    published: input.isPublished,
  });

  return NextResponse.json({ ok: true });
}

/** DELETE /api/instructor/courses — refused while enrolments exist. */
export async function DELETE(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as { id?: string };
  if (!payload.id) {
    return NextResponse.json({ ok: false, message: "id is required." }, { status: 400 });
  }

  const auth = await authorise(payload.id);
  if (auth.error) return auth.error;

  const { error } = await auth.supabase!.from("courses").delete().eq("id", payload.id);
  if (error) {
    return NextResponse.json(
      {
        ok: false,
        message: error.message.includes("enrolment")
          ? "This course has enrolled students. Unpublish it instead of deleting it."
          : error.message,
      },
      { status: 400 }
    );
  }

  await logAudit(auth.supabase!, auth.session!.user.id, "course.delete", "course", payload.id, {
    title: auth.course?.title,
  });

  return NextResponse.json({ ok: true });
}
