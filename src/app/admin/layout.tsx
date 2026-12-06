import { requireAdmin } from "@/lib/auth";
import { AdminNav } from "@/components/admin/admin-nav";
import { Container } from "@/components/layout/container";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdmin();
  return (
    <Container className="py-8">
      <div className="mb-6">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Administration
          </h1>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
            {session.profile.role === "super_admin" ? "Super Administrator" : "Administrator"}
          </span>
        </div>
        <p className="mt-1.5 text-sm text-slate-600">
          Platform operations: users, verification, moderation, competitions and
          analytics. Every administrative action is written to the audit log.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[220px_1fr]">
        <AdminNav />
        <div className="min-w-0">{children}</div>
      </div>
    </Container>
  );
}
