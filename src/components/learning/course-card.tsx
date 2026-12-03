import Link from "next/link";
import { Clock, Layers, Star, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/misc";
import type { CourseWithInstructor } from "@/lib/types";
import { formatNumber } from "@/lib/format";

export function CourseCard({
  course,
  lessonCount,
  progress,
}: {
  course: CourseWithInstructor;
  lessonCount?: number;
  progress?: number | null;
}) {
  return (
    <Link
      href={`/learning/${course.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-gradient-to-br from-emerald-600 via-emerald-500 to-teal-400">
        {course.thumbnail_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={course.thumbnail_url}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center px-4">
            <span className="text-center text-sm font-semibold uppercase tracking-[0.18em] text-white/90">
              {course.category}
            </span>
          </div>
        )}
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          <Badge variant="muted" className="bg-white/95 backdrop-blur">
            {course.level.charAt(0).toUpperCase() + course.level.slice(1)}
          </Badge>
          {course.visibility === "unlisted" ? (
            <Badge variant="warning" className="bg-amber-50/95">
              Unlisted
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-700">
          {course.category}
        </p>
        <h3 className="mt-1 line-clamp-2 text-sm font-semibold leading-5 text-slate-900 group-hover:text-emerald-800 sm:text-[15px]">
          {course.title}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-slate-500">{course.description}</p>

        {course.instructor ? (
          <p className="mt-2 truncate text-xs text-slate-500">
            <span className="text-slate-400">Instructor · </span>
            {course.instructor.full_name}
          </p>
        ) : null}

        <div className="mt-auto pt-3">
          {typeof progress === "number" ? (
            <div className="mb-2">
              <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                <span>Your progress</span>
                <span className="font-semibold text-emerald-700">{progress}%</span>
              </div>
              <Progress value={progress} />
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {course.estimated_minutes > 0
                ? `${Math.max(1, Math.round(course.estimated_minutes / 60))}h`
                : `${course.duration_hours}h`}
            </span>
            {typeof lessonCount === "number" && lessonCount > 0 ? (
              <span className="inline-flex items-center gap-1">
                <Layers className="h-3.5 w-3.5" />
                {lessonCount} lessons
              </span>
            ) : null}
            {course.rating_count > 0 ? (
              <span className="inline-flex items-center gap-1">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {Number(course.average_rating).toFixed(1)} ({course.rating_count})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-400">
                <Star className="h-3.5 w-3.5" />
                No ratings yet
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              {formatNumber(course.enrollment_count)}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
