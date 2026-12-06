import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Award,
  BadgeCheck,
  Clock,
  GraduationCap,
  Layers,
  PencilLine,
  Star,
  Target,
  Users,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { ConfigNotice } from "@/components/shared/config-notice";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Curriculum } from "@/components/learning/curriculum";
import { CourseQuiz } from "@/components/learning/course-quiz";
import { EnrolButton } from "@/components/learning/enrol-button";
import { CourseReviews, type ReviewRow } from "@/components/learning/course-reviews";
import { createClient } from "@/lib/supabase/server";
import { canTeach, getSessionContext } from "@/lib/auth";
import {
  countLessons,
  EMPTY_LEARNER_STATE,
  getActiveQuiz,
  getCourseBySlug,
  getCourseOutline,
  getCurriculum,
  getLearnerCourseState,
} from "@/lib/learning";
import { formatDate, formatNumber } from "@/lib/format";
import { getInitials } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const supabase = createClient();
  if (!supabase) return { title: "Course" };
  const { data } = await supabase
    .from("courses")
    .select("title, description")
    .eq("slug", params.slug)
    .maybeSingle();
  return data
    ? { title: data.title, description: data.description.slice(0, 160) }
    : { title: "Course" };
}

export default async function CoursePage({ params }: { params: { slug: string } }) {
  const supabase = createClient();
  const session = await getSessionContext();

  if (!supabase) {
    return (
      <Container className="py-8">
        <ConfigNotice service="Supabase database" />
      </Container>
    );
  }

  const course = await getCourseBySlug(supabase, params.slug);
  if (!course) notFound();

  const quiz = await getActiveQuiz(supabase, course.id);
  const isOwner = Boolean(session && (course.instructor_id === session.user.id || canTeach(session.profile)));

  // Draft courses stay invisible to learners — only the author and admins see them.
  if (!course.is_published && !isOwner) notFound();
  if (course.visibility === "private" && !isOwner) notFound();

  const learner = session
    ? await getLearnerCourseState(supabase, session.profile.id, course.id, quiz?.id ?? null)
    : EMPTY_LEARNER_STATE;

  const enrolledNow = learner.enrolled && learner.enrollmentStatus !== "withdrawn";

  // Learners read the full curriculum; visitors only receive the public outline,
  // because lesson content is protected by row-level security.
  const modules = enrolledNow || isOwner
    ? await getCurriculum(supabase, course.id)
    : await getCourseOutline(supabase, course.id);
  const totalLessons = countLessons(modules);

  const { data: reviewData } = await supabase
    .from("course_reviews")
    .select(
      "id, rating, title, body, created_at, updated_at, profile_id, profiles:profile_id(full_name, username, avatar_url)"
    )
    .eq("course_id", course.id)
    .eq("is_published", true)
    .eq("is_hidden", false)
    .order("created_at", { ascending: false })
    .limit(50);

  const reviews = ((reviewData ?? []) as unknown as ReviewRow[]).map((review) => ({
    ...review,
    author: review.author ?? null,
  }));
  const ownReview = session ? reviews.find((review) => review.profile_id === session.profile.id) : null;
  const average = reviews.length
    ? Math.round((reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) * 10) / 10
    : 0;

  const completedCount = modules.reduce(
    (sum, module) => sum + module.lessons.filter((lesson) => learner.completedLessonIds.includes(lesson.id)).length,
    0
  );

  const completed = Boolean(learner.enrollmentStatus && learner.progressPct >= 100);
  const hours = course.estimated_minutes > 0 ? Math.max(1, Math.round(course.estimated_minutes / 60)) : course.duration_hours;

  return (
    <>
      <div className="border-b border-slate-200 bg-slate-50">
        <Container className="py-8">
          <nav className="mb-4 text-sm text-slate-500" aria-label="Breadcrumb">
            <Link href="/learning" className="hover:text-emerald-700">
              Learning centre
            </Link>{" "}
            / {course.category}
          </nav>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr),320px] lg:gap-10">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="muted">{course.category}</Badge>
                <Badge variant={course.level === "advanced" ? "warning" : "default"}>
                  {course.level.charAt(0).toUpperCase() + course.level.slice(1)}
                </Badge>
                {!course.is_published ? <Badge variant="warning">Draft</Badge> : null}
                {course.visibility !== "public" ? (
                  <Badge variant="muted">{course.visibility === "unlisted" ? "Unlisted" : "Private"}</Badge>
                ) : null}
                {isOwner ? <Badge variant="default">You teach this</Badge> : null}
              </div>

              <h1 className="mt-3 max-w-3xl text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                {course.title}
              </h1>
              <p className="mt-3 max-w-2xl text-[15px] leading-7 text-slate-600">{course.description}</p>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
                {course.instructor ? (
                  <span className="inline-flex items-center gap-2">
                    <Avatar className="h-7 w-7">
                      {course.instructor.avatar_url ? (
                        <AvatarImage src={course.instructor.avatar_url} alt="" />
                      ) : null}
                      <AvatarFallback className="text-[10px]">
                        {getInitials(course.instructor.full_name)}
                      </AvatarFallback>
                    </Avatar>
                    <span>
                      <span className="text-slate-400">Instructor · </span>
                      <Link href={`/people/${course.instructor.username}`} className="font-medium text-slate-800 hover:text-emerald-700">
                        {course.instructor.full_name}
                      </Link>
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-slate-500">
                    <GraduationCap className="h-4 w-4" /> SYNTRIX faculty
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4" /> About {hours} hour{hours === 1 ? "" : "s"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="h-4 w-4" /> {modules.length} modules · {totalLessons} lessons
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4" /> {formatNumber(course.enrollment_count)} enrolled
                </span>
                {reviews.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                    {average.toFixed(1)} ({reviews.length})
                  </span>
                ) : null}
              </div>

              {course.tags.length > 0 ? (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {course.tags.map((tag) => (
                    <Link
                      key={tag}
                      href={`/learning?tag=${encodeURIComponent(tag)}`}
                      className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] text-slate-600 hover:border-emerald-300 hover:text-emerald-700"
                    >
                      #{tag}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Enrolment card */}
            <aside className="lg:sticky lg:top-[4.5rem] lg:self-start">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
                {course.thumbnail_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={course.thumbnail_url}
                    alt=""
                    className="mb-4 aspect-video w-full rounded-lg object-cover"
                  />
                ) : null}

                {learner.enrolled && learner.enrollmentStatus !== "withdrawn" ? (
                  <div className="mb-4">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Your progress</span>
                      <span className="font-semibold text-emerald-700">{learner.progressPct}%</span>
                    </div>
                    <Progress value={learner.progressPct} className="mt-1.5" />
                    <p className="mt-1.5 text-xs text-slate-500">
                      {completedCount} of {totalLessons} lessons complete
                      {learner.certificate ? " · certificate earned" : ""}
                    </p>
                  </div>
                ) : null}

                <EnrolButton
                  courseId={course.id}
                  courseSlug={course.slug}
                  signedIn={Boolean(session)}
                  enrolled={learner.enrolled}
                  status={learner.enrollmentStatus}
                  resumeLessonId={learner.lastLessonId}
                  completed={completed}
                />

                {learner.certificate ? (
                  <Button asChild variant="secondary" className="mt-2 w-full">
                    <Link href={`/certificates/${learner.certificate.code}`}>
                      <Award className="h-4 w-4" />
                      View certificate
                    </Link>
                  </Button>
                ) : null}

                {isOwner ? (
                  <Button asChild variant="outline" className="mt-2 w-full">
                    <Link href={`/instructor/courses/${course.id}`}>
                      <PencilLine className="h-4 w-4" />
                      Manage this course
                    </Link>
                  </Button>
                ) : null}

                <dl className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <dt>Level</dt>
                    <dd className="font-medium text-slate-900">
                      {course.level.charAt(0).toUpperCase() + course.level.slice(1)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt>Estimated time</dt>
                    <dd className="font-medium text-slate-900">{hours} hours</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt>Lessons</dt>
                    <dd className="font-medium text-slate-900">{totalLessons}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt>Assessment</dt>
                    <dd className="font-medium text-slate-900">
                      {quiz ? `${quiz.pass_pct}% to pass` : "Not published"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt>Certificate</dt>
                    <dd className="font-medium text-slate-900">On passing</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt>Updated</dt>
                    <dd className="font-medium text-slate-900">{formatDate(course.updated_at)}</dd>
                  </div>
                </dl>

                <p className="mt-4 flex items-start gap-2 rounded-lg bg-emerald-50 p-2.5 text-[11px] leading-5 text-emerald-800">
                  <BadgeCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Certificates are issued after a graded assessment. Every code can be verified
                  publicly.
                </p>
              </div>
            </aside>
          </div>
        </Container>
      </div>

      <Container className="py-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr),320px] lg:gap-10">
          <div className="space-y-6">
            {course.learning_objectives.length > 0 ? (
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <Target className="h-4 w-4 text-emerald-600" />
                  What you will be able to do
                </h2>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {course.learning_objectives.map((objective) => (
                    <li key={objective} className="flex items-start gap-2 text-sm leading-6 text-slate-600">
                      <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      {objective}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section id="curriculum" className="scroll-mt-24">
              <div className="mb-3 flex items-end justify-between">
                <h2 className="text-base font-semibold text-slate-900">Course curriculum</h2>
                <p className="text-xs text-slate-500">
                  {modules.length} modules · {totalLessons} lessons
                </p>
              </div>
              <Curriculum
                modules={modules}
                courseSlug={course.slug}
                completedLessonIds={learner.completedLessonIds}
                enrolled={enrolledNow}
                signedIn={Boolean(session)}
                lastLessonId={learner.lastLessonId}
                manageHref={isOwner ? `/instructor/courses/${course.id}` : undefined}
                defaultOpen={modules.length <= 4}
              />
            </section>

            <CourseQuiz
              courseId={course.id}
              quiz={quiz}
              signedIn={Boolean(session)}
              enrolled={learner.enrolled && learner.enrollmentStatus !== "withdrawn"}
              completedLessons={completedCount}
              totalLessons={totalLessons}
              certificateCode={learner.certificate?.code ?? null}
              attemptsUsed={learner.attemptsUsed}
            />

            <CourseReviews
              courseId={course.id}
              courseTitle={course.title}
              reviews={reviews}
              average={average}
              eligible={Boolean(
                session && learner.enrolled && learner.enrollmentStatus !== "withdrawn" && !isOwner
              )}
              ownReviewId={ownReview?.id ?? null}
              signedIn={Boolean(session)}
              authorName={session?.profile.full_name ?? "learner"}
            />
          </div>

          <aside className="space-y-4 lg:sticky lg:top-[4.5rem] lg:self-start">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
              <h2 className="text-sm font-semibold text-slate-900">Course at a glance</h2>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-emerald-600" /> {modules.length} modules
                </li>
                <li className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-emerald-600" /> {totalLessons} lessons
                </li>
                <li className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-emerald-600" /> {hours} hours of material
                </li>
                <li className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-emerald-600" /> Verifiable certificate
                </li>
              </ul>
            </div>

            {session ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
                <h2 className="text-sm font-semibold text-slate-900">Your learning</h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  {learner.enrolled
                    ? "Progress is saved lesson by lesson in your account."
                    : "Enrol to save progress, take the assessment and earn a certificate."}
                </p>
                <Button asChild variant="outline" size="sm" className="mt-3 w-full">
                  <Link href="/dashboard/learning">Open my learning</Link>
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <h2 className="text-sm font-semibold text-emerald-900">New to SYNTRIX?</h2>
                <p className="mt-1 text-xs leading-5 text-emerald-800">
                  Create a free account to enrol, track progress and earn certificates.
                </p>
                <Button asChild size="sm" className="mt-3 w-full">
                  <Link href="/signup">Create free account</Link>
                </Button>
              </div>
            )}
          </aside>
        </div>
      </Container>
    </>
  );
}
