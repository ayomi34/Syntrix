import type { Metadata } from "next";
import { requireInstructor } from "@/lib/auth";
import { CourseForm } from "@/components/instructor/course-form";

export const metadata: Metadata = { title: "Create a course" };

export const dynamic = "force-dynamic";

export default async function NewCoursePage() {
  await requireInstructor();

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <h2 className="text-sm font-semibold text-emerald-900">Start with the course shell</h2>
        <p className="mt-1 text-xs leading-5 text-emerald-800">
          Save the details first — the course is created as a draft owned by you. Next you will add
          modules and lessons, then the final assessment. Nothing is visible to learners until you
          publish it.
        </p>
      </div>
      <CourseForm />
    </div>
  );
}
