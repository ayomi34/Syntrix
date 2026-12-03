import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import { AccountHeader } from "@/components/dashboard/account-header";
import { AccountPanel } from "@/components/dashboard/account-panel";
import { AccountShell } from "@/components/dashboard/account-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatRelative } from "@/lib/format";
import { MarkAllReadButton } from "./mark-read-button";

export const metadata: Metadata = { title: "Notifications" };

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const session = await requireSession();
  const supabase = createClient();
  const { data: notifications } = await supabase!
    .from("notifications")
    .select("*")
    .eq("profile_id", session.profile.id)
    .order("created_at", { ascending: false })
    .limit(50);

  const rows = notifications ?? [];
  const unread = rows.filter((n) => !n.is_read).length;

  return (
    <AccountShell session={session}>
      <div className="space-y-5 sm:space-y-6">
        <AccountHeader
          eyebrow="Community"
          title="Notifications"
          description={
            unread > 0
              ? `You have ${unread} unread notification${unread === 1 ? "" : "s"} — moderation decisions, competition results, role changes and platform announcements.`
              : "Updates about your submissions, datasets, competitions and account."
          }
          actions={unread > 0 ? <MarkAllReadButton /> : undefined}
        />

        {rows.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            description="You will be notified about moderation decisions, competition results, role changes and platform announcements."
          />
        ) : (
          <AccountPanel
            title="All notifications"
            description={`${rows.length} notification${rows.length === 1 ? "" : "s"} on your account.`}
            icon={<Bell className="h-4 w-4 text-emerald-600" />}
            bodyClassName="p-2 sm:p-3"
          >
            <ul className="space-y-1">
              {rows.map((notification) => (
                <li key={notification.id}>
                  <Link
                    href={notification.link ?? "/notifications"}
                    className={`flex flex-col gap-1 rounded-lg px-3 py-3 transition-colors sm:flex-row sm:items-start sm:justify-between sm:gap-4 ${
                      notification.is_read
                        ? "hover:bg-slate-50"
                        : "bg-emerald-50 hover:bg-emerald-100"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {!notification.is_read ? (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                        ) : null}
                        <span className="text-sm font-semibold text-slate-900">
                          {notification.title}
                        </span>
                      </div>
                      <p className="mt-1 text-sm leading-6 text-slate-600">
                        {notification.body}
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-xs text-slate-400">
                      {formatRelative(notification.created_at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </AccountPanel>
        )}
      </div>
    </AccountShell>
  );
}
