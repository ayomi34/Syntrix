import { AccountUserCard } from "@/components/dashboard/account-user-card";
import { DashboardNav } from "@/components/dashboard/dashboard-nav";
import { Container } from "@/components/layout/container";
import { requireSession, type SessionContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * The account shell: an identity card and a grouped navigation rail on the
 * left, the page content on the right. Shared by the dashboard and the
 * notifications page so the whole account area feels like one product.
 *
 * Phones get a compact identity strip above the content — the navigation
 * itself lives in the fixed account tab bar at the bottom of the screen.
 */
export async function AccountShell({
  children,
  session,
}: {
  children: React.ReactNode;
  session?: SessionContext;
}) {
  const context = session ?? (await requireSession());
  const supabase = createClient();

  let unread = 0;
  if (supabase) {
    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", context.profile.id)
      .eq("is_read", false);
    unread = count ?? 0;
  }

  return (
    <Container className="py-4 sm:py-6 lg:py-8">
      <div className="grid gap-5 sm:gap-6 lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-8">
        <aside className="lg:sticky lg:top-[4.5rem] lg:self-start">
          <div className="lg:mb-5">
            <AccountUserCard profile={context.profile} unread={unread} />
          </div>
          <DashboardNav role={context.profile.role} unread={unread} />
        </aside>

        <div className="min-w-0">{children}</div>
      </div>
    </Container>
  );
}
