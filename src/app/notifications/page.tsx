import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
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
    <>
      <PageHeader
        title="Notifications"
        description={
          unread > 0
            ? `You have ${unread} unread notification${unread === 1 ? "" : "s"}.`
            : "Updates about your submissions, datasets, competitions and account."
        }
        actions={unread > 0 ? <MarkAllReadButton /> : undefined}
      />
      <Container className="py-8">
        {rows.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            description="You will be notified about moderation decisions, competition results, role changes and platform announcements."
          />
        ) : (
          <ul className="space-y-2">
            {rows.map((notification) => (
              <li
                key={notification.id}
                className={`rounded-lg border px-4 py-3.5 ${
                  notification.is_read
                    ? "border-slate-200 bg-white"
                    : "border-emerald-200 bg-emerald-50"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {notification.link ? (
                        <Link href={notification.link} className="hover:text-emerald-700">
                          {notification.title}
                        </Link>
                      ) : (
                        notification.title
                      )}
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{notification.body}</p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">
                    {formatRelative(notification.created_at)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Container>
    </>
  );
}
