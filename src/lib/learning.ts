import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Certificate,
  Course,
  CourseWithInstructor,
  Lesson,
  LessonType,
  Module,
  Quiz,
} from "@/lib/types";

/**
 * Shared LMS read helpers.
 *
 * Every number the learning interface shows is derived from rows in Supabase —
 * there are no hard-coded statistics. Row-level security does the actual access
 * control; these helpers only shape queries for the pages.
 */

export type CurriculumModule = Module & { lessons: Lesson[] };

export type CatalogueFilters = {
  q?: string;
  category?: string;
  level?: string;
  tag?: string;
  sort?: string;
};

export const COURSE_SORTS = [
  { key: "recommended", label: "Recommended" },
  { key: "newest", label: "Newest" },
  { key: "rating", label: "Highest rated" },
  { key: "popular", label: "Most enrolled" },
  { key: "duration", label: "Shortest first" },
] as const;

const INSTRUCTOR_FIELDS = "id, full_name, username, professional_title, avatar_url";

/** Attach the instructor's public profile fields to a course row. */
async function attachInstructors<T extends { instructor_id: string | null }>(
  supabase: SupabaseClient,
  rows: T[]
): Promise<(T & { instructor: CourseWithInstructor["instructor"] })[]> {
  const ids = [...new Set(rows.map((row) => row.instructor_id).filter(Boolean))] as string[];
  if (ids.length === 0) return rows.map((row) => ({ ...row, instructor: null }));

  const { data } = await supabase.from("profiles").select(INSTRUCTOR_FIELDS).in("id", ids);
  const byId = new Map((data ?? []).map((profile) => [profile.id, profile]));

  return rows.map((row) => ({
    ...row,
    instructor: row.instructor_id ? byId.get(row.instructor_id) ?? null : null,
  }));
}

/** Published, publicly listed courses with optional search and filters. */
export async function getCatalogueCourses(
  supabase: SupabaseClient,
  filters: CatalogueFilters
): Promise<CourseWithInstructor[]> {
  let query = supabase
    .from("courses")
    .select("*")
    .eq("is_published", true)
    .in("visibility", ["public", "unlisted"]);

  if (filters.level) query = query.eq("level", filters.level);
  if (filters.category) query = query.eq("category", filters.category);
  if (filters.q) {
    const term = filters.q.replace(/[%,]/g, " ").trim();
    if (term) query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%,category.ilike.%${term}%`);
  }
  if (filters.tag) query = query.contains("tags", [filters.tag]);

  switch (filters.sort) {
    case "newest":
      query = query.order("created_at", { ascending: false });
      break;
    case "rating":
      query = query.order("average_rating", { ascending: false }).order("rating_count", { ascending: false });
      break;
    case "popular":
      query = query.order("enrollment_count", { ascending: false });
      break;
    case "duration":
      query = query.order("estimated_minutes", { ascending: true });
      break;
    default:
      query = query.order("created_at", { ascending: true });
  }

  const { data } = await query.limit(120);
  return attachInstructors(supabase, (data ?? []) as (Course & { instructor_id: string | null })[]);
}

/** Categories actually present in the catalogue, with live counts. */
export async function getCatalogueFacets(supabase: SupabaseClient) {
  const { data } = await supabase
    .from("courses")
    .select("category, tags")
    .eq("is_published", true)
    .in("visibility", ["public", "unlisted"]);

  const categories = new Map<string, number>();
  const tags = new Map<string, number>();
  for (const row of (data ?? []) as { category: string; tags: string[] | null }[]) {
    categories.set(row.category, (categories.get(row.category) ?? 0) + 1);
    for (const tag of row.tags ?? []) tags.set(tag, (tags.get(tag) ?? 0) + 1);
  }

  return {
    categories: [...categories.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    tags: [...tags.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 24),
  };
}

/** One course by slug, regardless of publication state (RLS decides access). */
export async function getCourseBySlug(
  supabase: SupabaseClient,
  slug: string
): Promise<CourseWithInstructor | null> {
  const { data } = await supabase.from("courses").select("*").eq("slug", slug).maybeSingle();
  if (!data) return null;
  const [course] = await attachInstructors(supabase, [data as Course]);
  return (course as CourseWithInstructor) ?? null;
}

export async function getCourseById(
  supabase: SupabaseClient,
  id: string
): Promise<CourseWithInstructor | null> {
  const { data } = await supabase.from("courses").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  const [course] = await attachInstructors(supabase, [data as Course]);
  return (course as CourseWithInstructor) ?? null;
}

/** Modules with their lessons, ordered for display. */
export async function getCurriculum(
  supabase: SupabaseClient,
  courseId: string
): Promise<CurriculumModule[]> {
  const { data } = await supabase
    .from("modules")
    .select("*, lessons(*)")
    .eq("course_id", courseId)
    .order("position", { ascending: true });

  return ((data ?? []) as unknown as CurriculumModule[]).map((module) => ({
    ...module,
    lessons: [...(module.lessons ?? [])].sort((a, b) => a.position - b.position),
  }));
}

export async function getActiveQuiz(
  supabase: SupabaseClient,
  courseId: string
): Promise<Quiz | null> {
  const { data } = await supabase
    .from("quizzes")
    .select("*")
    .eq("course_id", courseId)
    .eq("is_published", true)
    .maybeSingle();
  return (data as Quiz | null) ?? null;
}

export type LearnerCourseState = {
  enrolled: boolean;
  enrollmentStatus: "active" | "completed" | "withdrawn" | null;
  progressPct: number;
  completedLessonIds: string[];
  certificate: Certificate | null;
  attemptsUsed: number;
  lastLessonId: string | null;
};

export const EMPTY_LEARNER_STATE: LearnerCourseState = {
  enrolled: false,
  enrollmentStatus: null,
  progressPct: 0,
  completedLessonIds: [],
  certificate: null,
  attemptsUsed: 0,
  lastLessonId: null,
};

/** Everything a learner's own view needs for one course. */
export async function getLearnerCourseState(
  supabase: SupabaseClient,
  profileId: string,
  courseId: string,
  quizId?: string | null
): Promise<LearnerCourseState> {
  const [progressResult, enrollmentResult, certificateResult, attemptResult] = await Promise.all([
    supabase
      .from("lesson_progress")
      .select("lesson_id, completed_at")
      .eq("profile_id", profileId),
    supabase
      .from("enrollments")
      .select("*")
      .eq("profile_id", profileId)
      .eq("course_id", courseId)
      .maybeSingle(),
    supabase
      .from("certificates")
      .select("*")
      .eq("profile_id", profileId)
      .eq("course_id", courseId)
      .maybeSingle(),
    quizId
      ? supabase
          .from("quiz_attempts")
          .select("id", { count: "exact", head: true })
          .eq("profile_id", profileId)
          .eq("quiz_id", quizId)
      : Promise.resolve({ count: 0 } as { count: number }),
  ]);

  const enrollment = enrollmentResult.data as
    | { status: "active" | "completed" | "withdrawn"; progress_pct: number; last_lesson_id: string | null }
    | null;

  return {
    enrolled: Boolean(enrollment),
    enrollmentStatus: enrollment?.status ?? null,
    progressPct: enrollment?.progress_pct ?? 0,
    completedLessonIds: (progressResult.data ?? [])
      .filter((row) => row.completed_at)
      .map((row) => row.lesson_id),
    certificate: (certificateResult.data as Certificate | null) ?? null,
    attemptsUsed: attemptResult.count ?? 0,
    lastLessonId: enrollment?.last_lesson_id ?? null,
  };
}

/** A course's lesson count — the denominator for progress. */
export function countLessons(modules: CurriculumModule[]): number {
  return modules.reduce((total, module) => total + module.lessons.length, 0);
}

/** Progress derived from completed lessons, never stored optimistically. */
export function progressFromLessons(modules: CurriculumModule[], completedIds: string[]): number {
  const total = countLessons(modules);
  if (total === 0) return 0;
  const done = modules.reduce(
    (count, module) => count + module.lessons.filter((lesson) => completedIds.includes(lesson.id)).length,
    0
  );
  return Math.min(100, Math.round((done / total) * 100));
}

/** Is this lesson inside the module set of this course? */
export function findLesson(
  modules: CurriculumModule[],
  lessonId: string
): { lesson: Lesson; module: CurriculumModule; index: number } | null {
  for (const module of modules) {
    const index = module.lessons.findIndex((lesson) => lesson.id === lessonId);
    if (index >= 0) return { lesson: module.lessons[index], module, index };
  }
  return null;
}

/** Flatten the curriculum into lesson order for next/previous navigation. */
export function flattenLessons(modules: CurriculumModule[]): Lesson[] {
  return modules.flatMap((module) => module.lessons);
}

/** Engagement numbers for the instructor workspace. */
export async function getCourseStats(supabase: SupabaseClient, courseId: string) {
  const [enrollments, completions, attempts, passed, reviews, lessonCount] = await Promise.all([
    supabase
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("course_id", courseId)
      .eq("status", "active"),
    supabase
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("course_id", courseId)
      .not("completed_at", "is", null),
    supabase
      .from("quiz_attempts")
      .select("id", { count: "exact", head: true })
      .eq("course_id", courseId),
    supabase
      .from("quiz_attempts")
      .select("id", { count: "exact", head: true })
      .eq("course_id", courseId)
      .eq("passed", true),
    supabase
      .from("course_reviews")
      .select("rating")
      .eq("course_id", courseId)
      .eq("is_published", true)
      .eq("is_hidden", false),
    supabase
      .from("lessons")
      .select("id, modules!inner(course_id)", { count: "exact", head: true })
      .eq("modules.course_id", courseId),
  ]);

  const ratings = ((reviews.data ?? []) as { rating: number }[]).map((row) => row.rating);
  return {
    activeStudents: enrollments.count ?? 0,
    completions: completions.count ?? 0,
    attempts: attempts.count ?? 0,
    passes: passed.count ?? 0,
    reviewCount: ratings.length,
    averageRating: ratings.length
      ? Math.round((ratings.reduce((sum, value) => sum + value, 0) / ratings.length) * 10) / 10
      : 0,
    lessonCount: lessonCount.count ?? 0,
  };
}

/** Rating distribution (1–5 stars) for a course. */
export function ratingDistribution(ratings: number[]) {
  return [5, 4, 3, 2, 1].map((star) => {
    const count = ratings.filter((rating) => rating === star).length;
    return {
      star,
      count,
      pct: ratings.length ? Math.round((count / ratings.length) * 100) : 0,
    };
  });
}

/**
 * Public course outline.
 *
 * Lesson *content* is protected by row-level security: only enrolled learners,
 * the course instructor and administrators can read a lesson row. Visitors get
 * this outline — titles, types, durations and preview flags — through a
 * security-definer function, which is exactly what a catalogue page needs.
 */
export async function getCourseOutline(
  supabase: SupabaseClient,
  courseId: string
): Promise<CurriculumModule[]> {
  const { data } = await supabase.rpc("course_outline", { target_course: courseId });
  const rows = (data ?? []) as unknown as {
    module_id: string;
    module_title: string;
    module_summary: string | null;
    module_position: number;
    lesson_id: string | null;
    lesson_title: string | null;
    lesson_type: LessonType;
    duration_minutes: number | null;
    lesson_position: number | null;
    is_free_preview: boolean | null;
  }[];

  const modules = new Map<string, CurriculumModule>();

  for (const row of rows) {
    if (!modules.has(row.module_id)) {
      modules.set(row.module_id, {
        id: row.module_id,
        course_id: courseId,
        title: row.module_title,
        summary: row.module_summary,
        position: row.module_position,
        lessons: [],
      });
    }
    if (row.lesson_id) {
      modules.get(row.module_id)!.lessons.push({
        id: row.lesson_id,
        module_id: row.module_id,
        title: row.lesson_title ?? "Lesson",
        content_md: "",
        duration_minutes: row.duration_minutes ?? 0,
        position: row.lesson_position ?? 0,
        lesson_type: row.lesson_type ?? "text",
        description: null,
        video_url: null,
        external_url: null,
        file_path: null,
        file_name: null,
        file_size_bytes: null,
        is_free_preview: Boolean(row.is_free_preview),
        updated_at: "",
      });
    }
  }

  return [...modules.values()].sort((a, b) => a.position - b.position);
}
