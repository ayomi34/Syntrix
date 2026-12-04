import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, BookOpen, GraduationCap, PlusCircle, Star, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { requireInstructor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCourseStats } from "@/lib/learning";
import { formatDate, formatNumber } from "@/lib/format";
import type { Course } from "@/lib/types";

export const metadata: Metadata = { title: "Instructor studio" };

export const dynamic = "force-dynamic";

export default async function InstructorPage() {
  const session = await requireInstructor();
  const supabase = createClient()!;
  const isAdmin = ["admin", "super_admin"].includes(session.profile.role);

  let query = supabase.from("courses").select("*").order("created_at", { ascending: false });
  if (!isAdmin) query = query.eq("instructor_id", session.user.id);
  const { data } = await query;
  const courses = (data ?? []) as Course[];

  const stats = await Promise.all(courses.map((course) => getCourseStats(supabase, course.id)));
  const totals = stats.reduce(
    (accumulator, entry) => ({
      students: accumulator.students + entry.activeStudents,
      completions: accumulator.completions + entry.completions,
      attempts: accumulator.attempts + entry.attempts,
      passes: accumulator.passes + entry.passes,
    }),
    { students: 0, completions: 0, attempts: 0, passes: 0 }
  );

  const published = courses.filter((course) => course.is_published).length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        {[
          { label: "Courses", value: courses.length, hint: `${published} published`, icon: BookOpen },
          { label: "Active students", value: totals.students, hint: "across your courses", icon: Users },
          { label: "Completions", value: totals.completions, hint: "all lessons finished", icon: GraduationCap },
          {
            label: "Assessment passes",
            value: totals.passes,
            hint: `${totals.attempts} attempts`,
            icon: BarChart3,
          },
        ].map((tile) => (
          <div key={tile.label} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-card sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase leading-4 tracking-[0.12em] text-slate-400">
                {tile.label}
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50">
                <tile.icon className="h-4 w-4 text-emerald-600" />
              </span>
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{formatNumber(tile.value)}</p>
            <p className="mt-0.5 text-xs text-slate-500">{tile.hint}</p>
          </div>
        ))}
      </div>

      {courses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="You have not created a course yet"
          description="A course starts as a draft. Add modules, lessons and a final assessment, then publish it when it is ready for learners."
          action={
            <Button asChild>
              <Link href="/instructor/courses/new">
                <PlusCircle className="h-4 w-4" />
                Create your first course
              </Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {courses.map((course, index) => {
            const entry = stats[index];
            return (
              <li
                key={course.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-card transition-colors hover:border-emerald-200 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={course.is_published ? "default" : "warning"}>
                        {course.is_published ? "Published" : "Draft"}
                      </Badge>
                      <Badge variant="muted">{course.level}</Badge>
                      <Badge variant="muted">{course.category}</Badge>
                      {course.visibility !== "public" ? (
                        <Badge variant="muted">{course.visibility}</Badge>
                      ) : null}
                    </div>
                    <h2 className="mt-2 truncate text-base font-semibold text-slate-900">
                      <Link href={`/instructor/courses/${course.id}`} className="hover:text-emerald-700">
                        {course.title}
                      </Link>
                    </h2>
                    <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{course.description}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button asChild size="sm">
                      <Link href={`/instructor/courses/${course.id}`}>Manage</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/instructor/courses/${course.id}/students`}>Students</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/learning/${course.slug}`}>Preview</Link>
                    </Button>
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-5">
                  <div>
                    <dt className="text-slate-400">Students</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">{entry.activeStudents}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Completed</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">{entry.completions}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Attempts</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {entry.attempts} · {entry.passes} passed
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Lessons</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">{entry.lessonCount}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Rating</dt>
                    <dd className="mt-0.5 flex items-center gap-1 font-semibold text-slate-900">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {entry.reviewCount > 0 ? `${entry.averageRating.toFixed(1)} (${entry.reviewCount})` : "None"}
                    </dd>
                  </div>
                </dl>

                <p className="mt-2 text-[11px] text-slate-400">Updated {formatDate(course.updated_at)}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
