import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { ReportActions } from "@/components/admin/actions";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Admin · Reports" };

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const supabase = createClient()!;
  const [{ data: openReports }, { data: resolvedReports }] = await Promise.all([
    supabase
      .from("reports")
      .select("*, profiles(username, full_name)")
      .eq("status", "open")
      .order("created_at", { ascending: true }),
    supabase
      .from("reports")
      .select("*, profiles(username, full_name)")
      .neq("status", "open")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const entityLink = (entityType: string, entityId: string) => {
    switch (entityType) {
      case "post":
        return `/community/${entityId}`;
      case "dataset":
        return `/datasets`;
      case "competition":
        return `/competitions`;
      case "project":
        return `/projects`;
      case "organisation":
        return `/organisations`;
      case "profile":
        return `/people`;
      default:
        return "/";
    }
  };

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-semibold text-slate-900">Open reports</h2>
        <p className="mt-1 text-sm text-slate-600">
          Reports cover copyright, licensing, privacy and quality concerns. Act on
          content violations promptly — Nigerian data protection law applies to
          personal data published on the platform.
        </p>
        <div className="mt-4 space-y-3">
          {(openReports ?? []).length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
              No open reports. The community is behaving.
            </p>
          ) : (
            (openReports ?? []).map((report) => (
              <div key={report.id} className="rounded-xl border border-slate-200 bg-white shadow-card p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="warning">{report.entity_type}</Badge>
                      <span className="text-xs text-slate-400">
                        {formatDateTime(report.created_at)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-700">{report.reason}</p>
                    <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
                      <span>
                        Reported by{" "}
                        {(report.profiles as unknown as { username: string } | null)?.username ??
                          "unknown"}
                      </span>
                      <Link
                        href={entityLink(report.entity_type, report.entity_id)}
                        className="font-medium text-emerald-700 hover:underline"
                      >
                        View reported content
                      </Link>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <ReportActions reportId={report.id} />
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-slate-900">Recently resolved</h2>
        <div className="mt-4 space-y-2">
          {(resolvedReports ?? []).map((report) => (
            <div
              key={report.id}
              className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-4 py-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Badge variant={report.status === "resolved" ? "default" : "muted"}>
                    {report.status}
                  </Badge>
                  <span className="truncate text-sm text-slate-600">{report.reason}</span>
                </div>
                {report.resolution_note ? (
                  <div className="mt-1 text-xs text-slate-400">{report.resolution_note}</div>
                ) : null}
              </div>
              <span className="shrink-0 text-xs text-slate-400">
                {formatDateTime(report.created_at)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
