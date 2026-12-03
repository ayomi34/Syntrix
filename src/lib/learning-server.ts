import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { canTeach, getSessionContext, isAdmin, type SessionContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * Server-side guard for course authoring routes.
 *
 * Row-level security already restricts writes to the owning instructor, but an
 * explicit check here produces a useful message and prevents a request from
 * reaching the database at all when the caller is not teaching staff.
 */
export type CourseAuth =
  | { error: NextResponse }
  | { error: null; session: SessionContext; supabase: SupabaseClient; course: CourseRow };

type CourseRow = { id: string; title: string; slug: string; instructor_id: string | null };

export async function authoriseCourse(courseId: string | null): Promise<CourseAuth> {
  if (!courseId) {
    return {
      error: NextResponse.json({ ok: false, message: "courseId is required." }, { status: 400 }),
    };
  }

  const session = await getSessionContext();
  if (!session) {
    return { error: NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 }) };
  }
  if (!canTeach(session.profile)) {
    return {
      error: NextResponse.json({ ok: false, message: "Instructor access required." }, { status: 403 }),
    };
  }

  const supabase = createClient();
  if (!supabase) {
    return {
      error: NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 }),
    };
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
    return {
      error: NextResponse.json(
        { ok: false, message: "You can only manage courses you own." },
        { status: 403 }
      ),
    };
  }

  return { error: null, session, supabase, course: course as CourseRow };
}

/** Resolve the course that owns a module, then re-use the standard guard. */
export async function authoriseModule(moduleId: string | null): Promise<CourseAuth> {
  if (!moduleId) {
    return { error: NextResponse.json({ ok: false, message: "moduleId is required." }, { status: 400 }) };
  }
  const supabase = createClient();
  if (!supabase) {
    return { error: NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 }) };
  }
  const { data } = await supabase.from("modules").select("course_id").eq("id", moduleId).maybeSingle();
  return authoriseCourse(data?.course_id ?? null);
}

/** Resolve the course that owns a lesson, then re-use the standard guard. */
export async function authoriseLesson(lessonId: string | null): Promise<CourseAuth> {
  if (!lessonId) {
    return { error: NextResponse.json({ ok: false, message: "lessonId is required." }, { status: 400 }) };
  }
  const supabase = createClient();
  if (!supabase) {
    return { error: NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 }) };
  }
  const { data } = await supabase
    .from("lessons")
    .select("module_id, modules!inner(course_id)")
    .eq("id", lessonId)
    .maybeSingle();
  const courseId = (data as unknown as { modules?: { course_id?: string } } | null)?.modules?.course_id ?? null;
  return authoriseCourse(courseId);
}
