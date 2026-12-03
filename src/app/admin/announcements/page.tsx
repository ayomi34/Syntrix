import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { AnnouncementForm } from "./announcement-form";

export const metadata: Metadata = { title: "Admin · Announcements" };

export const dynamic = "force-dynamic";

export default async function AdminAnnouncementsPage() {
  const session = await requireAdmin();
  const supabase = createClient()!;
  const { data: announcements } = await supabase
    .from("announcements")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-semibold text-slate-900">Publish an announcement</h2>
        <p className="mt-1 text-sm text-slate-600">
          Announcements appear in the platform feed and notify members. Write for
          the whole community: clear, factual and actionable.
        </p>
        <div className="mt-4 max-w-2xl">
          <AnnouncementForm actorId={session.profile.id} />
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-slate-900">Published announcements</h2>
        <div className="mt-4 space-y-3">
          {(announcements ?? []).length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
              No announcements published yet.
            </p>
          ) : (
            (announcements ?? []).map((announcement) => (
              <div key={announcement.id} className="rounded-xl border border-slate-200 bg-white shadow-card p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {announcement.title}
                  </h3>
                  <span className="text-xs text-slate-400">
                    {announcement.published_at
                      ? `Published ${formatDate(announcement.published_at)}`
                      : "Draft"}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                  {announcement.body}
                </p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
