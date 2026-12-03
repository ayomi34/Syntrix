import type { Metadata } from "next";
import Link from "next/link";
import { GraduationCap, Search, SlidersHorizontal, X } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfigNotice } from "@/components/shared/config-notice";
import { TabNav } from "@/components/shared/tab-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CourseCard } from "@/components/learning/course-card";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { LEARNING_LEVELS } from "@/lib/constants";
import { COURSE_SORTS, getCatalogueCourses, getCatalogueFacets } from "@/lib/learning";
import type { CourseWithInstructor } from "@/lib/types";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = {
  title: "Learning centre",
  description:
    "SYNTRIX courses in data science, AI and research: Python, SQL, statistics, machine learning and more — with graded assessments and verifiable certificates.",
};

export const dynamic = "force-dynamic";

export default async function LearningPage({
  searchParams,
}: {
  searchParams: { q?: string; level?: string; category?: string; tag?: string; sort?: string };
}) {
  const supabase = createClient();
  const session = await getSessionContext();

  const q = searchParams.q?.trim() ?? "";
  const level = searchParams.level ?? "";
  const category = searchParams.category ?? "";
  const tag = searchParams.tag ?? "";
  const sort = searchParams.sort ?? "recommended";
  const filtered = Boolean(q || level || category || tag);

  let courses: CourseWithInstructor[] = [];
  let facets = { categories: [] as { name: string; count: number }[], tags: [] as { name: string; count: number }[] };
  const lessonCounts = new Map<string, number>();
  const progressByCourse = new Map<string, number>();

  if (supabase) {
    [courses, facets] = await Promise.all([
      getCatalogueCourses(supabase, { q, level, category, tag, sort }),
      getCatalogueFacets(supabase),
    ]);

    const courseIds = courses.map((course) => course.id);
    if (courseIds.length > 0) {
      // Lesson totals are maintained by database triggers from real lesson rows.
      for (const course of courses) lessonCounts.set(course.id, course.lesson_count ?? 0);

      if (session) {
        const { data: enrollmentRows } = await supabase
          .from("enrollments")
          .select("course_id, progress_pct, status")
          .eq("profile_id", session.profile.id)
          .in("course_id", courseIds);
        for (const row of (enrollmentRows ?? []) as { course_id: string; progress_pct: number; status: string }[]) {
          if (row.status !== "withdrawn") progressByCourse.set(row.course_id, row.progress_pct);
        }
      }
    }
  }

  const totalEnrolments = courses.reduce((sum, course) => sum + course.enrollment_count, 0);
  const activeFilterCount = [q, level, category, tag].filter(Boolean).length;

  function filterHref(next: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    const merged = { q, level, category, tag, sort: sort === "recommended" ? "" : sort, ...next };
    for (const [key, value] of Object.entries(merged)) {
      if (value) params.set(key, value);
    }
    const query = params.toString();
    return query ? `/learning?${query}` : "/learning";
  }

  return (
    <>
      <PageHeader
        title="SYNTRIX Learning Centre"
        description="Structured courses built for Nigerian learners and the global market: practical modules, a graded final assessment and verifiable certificates issued only after a passing result."
      />

      <Container className="py-8">
        {!supabase ? (
          <ConfigNotice service="Supabase database" />
        ) : (
          <div className="space-y-6">
            {/* Search + sort */}
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card sm:p-4">
              <form action="/learning" method="get" className="flex flex-col gap-2 sm:flex-row">
                <label className="relative flex-1">
                  <span className="sr-only">Search courses</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    name="q"
                    defaultValue={q}
                    placeholder="Search courses, topics or skills"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  />
                </label>
                {level ? <input type="hidden" name="level" value={level} /> : null}
                {category ? <input type="hidden" name="category" value={category} /> : null}
                {tag ? <input type="hidden" name="tag" value={tag} /> : null}
                <div className="flex gap-2">
                  <label className="relative">
                    <span className="sr-only">Sort courses</span>
                    <SlidersHorizontal className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <select
                      name="sort"
                      defaultValue={sort}
                      className="h-10 rounded-lg border border-slate-300 bg-white pl-8 pr-8 text-sm text-slate-700 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    >
                      {COURSE_SORTS.map((option) => (
                        <option key={option.key} value={option.key}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button type="submit" className="h-10">
                    Search
                  </Button>
                </div>
              </form>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Category
                </span>
                <Link
                  href={filterHref({ category: undefined })}
                  className={`rounded-full px-2.5 py-1 text-xs transition-colors ${
                    category ? "text-slate-600 hover:bg-slate-100" : "bg-emerald-100 font-medium text-emerald-800"
                  }`}
                >
                  All
                </Link>
                {facets.categories.map((item) => (
                  <Link
                    key={item.name}
                    href={filterHref({ category: item.name })}
                    className={`rounded-full px-2.5 py-1 text-xs transition-colors ${
                      category === item.name
                        ? "bg-emerald-100 font-medium text-emerald-800"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {item.name} <span className="text-slate-400">{item.count}</span>
                  </Link>
                ))}
              </div>

              {facets.tags.length > 0 ? (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    Tags
                  </span>
                  {facets.tags.map((item) => (
                    <Link
                      key={item.name}
                      href={filterHref({ tag: tag === item.name ? undefined : item.name })}
                      className={`rounded-full border px-2 py-0.5 text-[11px] transition-colors ${
                        tag === item.name
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      #{item.name}
                    </Link>
                  ))}
                </div>
              ) : null}

              {activeFilterCount > 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-500">Filtering by:</span>
                  {q ? <Badge variant="muted">“{q}”</Badge> : null}
                  {level ? <Badge variant="muted">{level}</Badge> : null}
                  {category ? <Badge variant="muted">{category}</Badge> : null}
                  {tag ? <Badge variant="muted">{`#${tag}`}</Badge> : null}
                  <Link
                    href="/learning"
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700"
                  >
                    <X className="h-3 w-3" /> Clear
                  </Link>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <TabNav
                label="Filter by level"
                items={[
                  { href: filterHref({ level: undefined }), label: "All levels", active: !level },
                  ...LEARNING_LEVELS.map((item) => ({
                    href: filterHref({ level: item.key }),
                    label: item.label,
                    active: level === item.key,
                  })),
                ]}
              />
              <p className="text-xs text-slate-500">
                {formatNumber(courses.length)} course{courses.length === 1 ? "" : "s"} ·{" "}
                {formatNumber(totalEnrolments)} enrolment{totalEnrolments === 1 ? "" : "s"}
              </p>
            </div>

            {courses.length === 0 ? (
              <EmptyState
                icon={GraduationCap}
                title={filtered ? "No courses match those filters" : "The catalogue is being prepared"}
                description={
                  filtered
                    ? "Try a different search term, clear the filters, or browse every level."
                    : "Courses appear here as soon as an instructor publishes them. Check back shortly."
                }
                action={
                  filtered ? (
                    <Button asChild variant="outline">
                      <Link href="/learning">Clear filters</Link>
                    </Button>
                  ) : (
                    <Button asChild variant="outline">
                      <Link href="/dashboard/learning">Go to my learning</Link>
                    </Button>
                  )
                }
              />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {courses.map((course) => (
                  <li key={course.id}>
                    <CourseCard
                      course={course}
                      lessonCount={lessonCounts.get(course.id)}
                      progress={progressByCourse.get(course.id) ?? null}
                    />
                  </li>
                ))}
              </ul>
            )}

            {session ? (
              <p className="text-center text-sm text-slate-500">
                Continue where you left off in{" "}
                <Link href="/dashboard/learning" className="font-medium text-emerald-700 hover:underline">
                  my learning
                </Link>
                .
              </p>
            ) : (
              <p className="text-center text-sm text-slate-500">
                <Link href="/signup" className="font-medium text-emerald-700 hover:underline">
                  Create a free account
                </Link>{" "}
                to enrol and keep your progress.
              </p>
            )}
          </div>
        )}
      </Container>
    </>
  );
}
