import type { Metadata } from "next";
import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfigNotice } from "@/components/shared/config-notice";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { LEARNING_LEVELS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Course } from "@/lib/types";

export const metadata: Metadata = {
  title: "Learning centre",
  description:
    "Learn data science, AI and research skills with SYNTRIX courses: Python, SQL, Excel, statistics, Power BI, machine learning and more.",
};

export const dynamic = "force-dynamic";

export default async function LearningPage({
  searchParams,
}: {
  searchParams: { level?: string };
}) {
  const supabase = createClient();
  const level = searchParams.level ?? "";

  let courses: Course[] = [];
  if (supabase) {
    let query = supabase
      .from("courses")
      .select("*")
      .eq("is_published", true)
      .order("created_at", { ascending: true });
    if (level) query = query.eq("level", level);
    const { data } = await query;
    courses = (data ?? []) as Course[];
  }

  return (
    <>
      <PageHeader
        title="SYNTRIX Learning Centre"
        description="Structured courses built for Nigerian learners and the global market: practical projects, knowledge checks and verifiable certificates issued only on real completion."
      />
      <Container className="py-8">
        {!supabase ? (
          <ConfigNotice service="Supabase database" />
        ) : (
          <>
            <nav className="mb-6 flex flex-wrap gap-2" aria-label="Filter by level">
              <Link
                href="/learning"
                className={cn(
                  "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                  !level
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                )}
              >
                All levels
              </Link>
              {LEARNING_LEVELS.map((item) => (
                <Link
                  key={item.key}
                  href={`/learning?level=${item.key}`}
                  className={cn(
                    "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                    level === item.key
                      ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            {courses.length === 0 ? (
              <EmptyState
                icon={GraduationCap}
                title="No courses at this level yet"
                description="Try another level — the catalogue grows as courses are published by the learning team."
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {courses.map((course) => (
                  <Link
                    key={course.id}
                    href={`/learning/${course.slug}`}
                    className="group flex flex-col rounded-lg border border-slate-200 bg-white p-5 transition-colors hover:border-emerald-300"
                  >
                    <div className="flex items-center justify-between">
                      <Badge variant="muted">{course.category}</Badge>
                      <Badge variant={course.level === "advanced" ? "warning" : "default"}>
                        {course.level.charAt(0).toUpperCase() + course.level.slice(1)}
                      </Badge>
                    </div>
                    <h2 className="mt-3 text-base font-semibold text-slate-900 group-hover:text-emerald-700">
                      {course.title}
                    </h2>
                    <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">
                      {course.description.length > 130
                        ? `${course.description.slice(0, 130)}…`
                        : course.description}
                    </p>
                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span>{course.duration_hours} hours</span>
                      <span className="font-medium text-emerald-700">Certificate included</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </Container>
    </>
  );
}
