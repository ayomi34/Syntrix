import { AccountUserCard } from "@/components/dashboard/account-user-card";
import { DashboardNav } from "@/components/dashboard/dashboard-nav";
import { Container } from "@/components/layout/container";
import { requireSession, type SessionContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * The account shell: a compact identity card and structured navigation rail on
 * the left, with the active workspace view on the right. On phones the rail is
 * hidden and the header avatar menu is the only navigation — one menu, opened
 * from the profile icon, instead of a second in-page one.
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
        <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-7">
          {/* Phones have no rail at all: the header avatar menu is the single
              navigation and the page content starts straight away. */}
          <aside className="hidden space-y-3.5 lg:sticky lg:top-[4.5rem] lg:block lg:self-start">
            <AccountUserCard profile={context.profile} />
            <DashboardNav role={context.profile.role} unread={unread} />
          </aside>

          <div className="min-w-0 max-w-full overflow-x-clip">{children}</div>
        </div>
      </Container>
    </div>
  );
}
