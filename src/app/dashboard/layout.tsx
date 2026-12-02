import { requireSession } from "@/lib/auth";
import { DashboardNav } from "@/components/dashboard/dashboard-nav";
import { Container } from "@/components/layout/container";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();

  return (
    <Container className="py-8">
      <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
        <DashboardNav
          username={session.profile.username}
          role={session.profile.role}
        />
        <div className="min-w-0">{children}</div>
      </div>
    </Container>
  );
}
