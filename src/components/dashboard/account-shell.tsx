import { AccountUserCard } from "@/components/dashboard/account-user-card";
import { DashboardNav } from "@/components/dashboard/dashboard-nav";
import { MobileWorkspaceNav } from "@/components/dashboard/mobile-workspace-nav";
import { Container } from "@/components/layout/container";
import { requireSession, type SessionContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * The account shell: a compact identity card and structured navigation rail on
 * the left, with the active workspace view on the right. On phones the rail
 * folds into one stacked block — identity strip, then an expandable workspace
 * menu — so no space is eaten by a fixed bar at the bottom of the screen.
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
    <div className="flex-1 bg-slate-50/60">
      <Container className="py-3 sm:py-5 lg:py-7">
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-7">
          <aside className="space-y-2.5 lg:sticky lg:top-[4.5rem] lg:space-y-3.5 lg:self-start">
            <MobileWorkspaceNav role={context.profile.role} unread={unread} />
            <AccountUserCard profile={context.profile} unread={unread} />
            <DashboardNav role={context.profile.role} unread={unread} />
          </aside>

          <div className="min-w-0">{children}</div>
        </div>
      </Container>
    </div>
  );
}
