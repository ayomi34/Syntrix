import Link from "next/link";
import { requireInstructor } from "@/lib/auth";
import { Container } from "@/components/layout/container";
import { InstructorNav } from "@/components/instructor/instructor-nav";

export const dynamic = "force-dynamic";

export default async function InstructorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireInstructor();

  return (
    <Container className="py-8">
      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Instructor studio</h1>
          <p className="mt-1 text-sm text-slate-600">
            Build courses, write lessons, manage assessments and follow your students. Every
            action is enforced by database permissions, not just this interface.
          </p>
        </div>
        <Link href="/learning" className="text-sm font-medium text-emerald-700 hover:underline">
          View the public catalogue →
        </Link>
      </div>
      <InstructorNav role={session.profile.role} />
      <div className="mt-5">{children}</div>
    </Container>
  );
}
