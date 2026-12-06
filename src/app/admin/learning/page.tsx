import type { Metadata } from "next";
import Link from "next/link";
import { Award, BookOpen, ExternalLink, GraduationCap, Star, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { CoursePublishToggle, CertificateRevokeButton, ReviewModerationButton } from "@/components/admin/lms-actions";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCourseStats } from "@/lib/learning";
import { formatDate, formatNumber } from "@/lib/format";
import type { Course } from "@/lib/types";

export const metadata: Metadata = { title: "LMS administration" };

export const dynamic = "force-dynamic";

export default async function AdminLearningPage() {
  // Checked in the page as well as the layout: the page body still runs when
  // the layout redirects, and this keeps the queries tied to a verified admin.
  await requireAdmin();
  const supabase = createClient()!;

  const [{ data: courseData }, { data: certificateData }, { count: enrollmentCount }, { count: attemptCount }, { data: reviewData }] =
    await Promise.all([
      supabase.from("courses").select("*").order("created_at", { ascending: false }),
      supabase
        .from("certificates")
        .select("id, code, title, issued_at, status, courses(title), profiles(full_name)")
        .order("issued_at", { ascending: false })
        .limit(30),
      supabase.from("enrollments").select("id", { count: "exact", head: true }),
      supabase.from("quiz_attempts").select("id", { count: "exact", head: true }),
      supabase
        .from("course_reviews")
        .select("id, rating, title, body, is_hidden, created_at, courses(title), profiles(full_name)")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

  const courses = (courseData ?? []) as Course[];
  const stats = await Promise.all(courses.map((course) => getCourseStats(supabase, course.id)));

  const certificates = (certificateData ?? []) as unknown as {
    id: string;
    code: string;
    title: string;
    issued_at: string;
    status: "active" | "revoked";
    courses: { title: string } | null;
    profiles: { full_name: string } | null;
  }[];

  const reviews = (reviewData ?? []) as unknown as {
    id: string;
    rating: number;
    title: string | null;
    body: string | null;
    is_hidden: boolean;
    created_at: string;
    courses: { title: string } | null;
    profiles: { full_name: string } | null;
  }[];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Courses", value: courses.length, icon: BookOpen },
          { label: "Enrolments", value: enrollmentCount ?? 0, icon: Users },
          { label: "Attempts", value: attemptCount ?? 0, icon: GraduationCap },
          { label: "Certificates", value: certificates.length, icon: Award },
        ].map((tile) => (
          <div key={tile.label} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-card">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                {tile.label}
              </span>
              <tile.icon className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1.5 text-2xl font-semibold text-slate-900">{formatNumber(tile.value)}</p>
          </div>
        ))}
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-900">All courses</h2>
        {courses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No courses yet"
            description="Courses created by instructors appear here for publishing, visibility and ownership review."
          />
        ) : (
          <ul className="space-y-2">
            {courses.map((course, index) => (
              <li key={course.id} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-card">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={course.is_published ? "default" : "warning"}>
                        {course.is_published ? "Published" : "Draft"}
                      </Badge>
                      <Badge variant="muted">{course.visibility}</Badge>
                      <Badge variant="muted">{course.level}</Badge>
                    </div>
                    <p className="mt-1.5 truncate text-sm font-semibold text-slate-900">{course.title}</p>
                    <p className="text-xs text-slate-500">
                      {stats[index].activeStudents} students · {stats[index].lessonCount} lessons ·{" "}
                      {stats[index].reviewCount > 0 ? (
                        <>
                          <Star className="inline h-3 w-3 fill-amber-400 text-amber-400" />{" "}
                          {stats[index].averageRating.toFixed(1)}
                        </>
                      ) : (
                        "no ratings"
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <CoursePublishToggle courseId={course.id} isPublished={course.is_published} />
                    <Link
                      href={`/learning/${course.slug}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                    >
                      View <ExternalLink className="h-3 w-3" />
                    </Link>
                    <Link
                      href={`/instructor/courses/${course.id}`}
                      className="text-xs font-medium text-slate-600 hover:underline"
                    >
                      Manage
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-900">Recent certificates</h2>
        {certificates.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
            No certificates issued yet. They are created automatically inside the database when a
            learner passes an assessment.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-card">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Learner</th>
                  <th className="px-3 py-2 font-medium">Course</th>
                  <th className="px-3 py-2 font-medium">Code</th>
                  <th className="px-3 py-2 font-medium">Issued</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {certificates.map((certificate) => (
                  <tr key={certificate.id}>
                    <td className="px-3 py-2 text-slate-800">{certificate.profiles?.full_name ?? "None"}</td>
                    <td className="px-3 py-2 text-slate-600">{certificate.courses?.title ?? certificate.title}</td>
                    <td className="px-3 py-2">
                      <Link
                        href={`/certificates/${certificate.code}`}
                        className="font-mono text-[11px] text-emerald-700 hover:underline"
                      >
                        {certificate.code}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-500">{formatDate(certificate.issued_at)}</td>
                    <td className="px-3 py-2">
                      <Badge variant={certificate.status === "active" ? "default" : "warning"}>
                        {certificate.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">
                      <CertificateRevokeButton code={certificate.code} status={certificate.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-900">Review moderation</h2>
        {reviews.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
            No course reviews yet. Only enrolled learners can review, and only one review per course.
          </p>
        ) : (
          <ul className="space-y-2">
            {reviews.map((review) => (
              <li key={review.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      {review.profiles?.full_name ?? "SYNTRIX learner"} ·{" "}
                      <span className="text-amber-500">{"★".repeat(review.rating)}</span>
                      {review.is_hidden ? (
                        <Badge variant="warning" className="ml-2">
                          Hidden
                        </Badge>
                      ) : null}
                    </p>
                    <p className="text-xs text-slate-500">{review.courses?.title ?? "Course"}</p>
                    {review.title ? (
                      <p className="mt-1 text-sm text-slate-700">{review.title}</p>
                    ) : null}
                    {review.body ? (
                      <p className="mt-1 line-clamp-3 text-xs leading-5 text-slate-600">{review.body}</p>
                    ) : null}
                  </div>
                  <div className="shrink-0">
                    <ReviewModerationButton reviewId={review.id} isHidden={review.is_hidden} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
