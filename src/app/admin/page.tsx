import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime, formatNumber } from "@/lib/format";
import { Container } from "@/components/layout/container";
import { ConfigNotice } from "@/components/shared/config-notice";

export const metadata: Metadata = { title: "Admin analytics" };

export const dynamic = "force-dynamic";

async function count(
  supabase: NonNullable<ReturnType<typeof createClient>>,
  table: string,
  filters?: (query: any) => any
): Promise<number> {
  let query = supabase.from(table).select("id", { count: "exact", head: true });
  if (filters) query = filters(query);
  const { count: value } = await query;
  return value ?? 0;
}

export default async function AdminAnalyticsPage() {
  const supabase = createClient();

  if (!supabase) {
    return (
      <Container className="py-12">
        <ConfigNotice service="Supabase database" />
      </Container>
    );
  }

  const [
    users,
    verifiedOrgs,
    pendingOrgs,
    approvedDatasets,
    pendingDatasets,
    openCompetitions,
    submissions,
    scoredSubmissions,
    openReports,
    posts,
    enrollments,
  ] = await Promise.all([
    count(supabase, "profiles"),
    count(supabase, "organisations", (q) => q.eq("verification_status", "verified")),
    count(supabase, "organisations", (q) => q.eq("verification_status", "pending")),
    count(supabase, "datasets", (q) => q.eq("status", "approved")),
    count(supabase, "datasets", (q) => q.eq("status", "pending")),
    count(supabase, "competitions", (q) => q.in("status", ["open", "upcoming"])),
    count(supabase, "submissions"),
    count(supabase, "submissions", (q) => q.eq("status", "scored")),
    count(supabase, "reports", (q) => q.eq("status", "open")),
    count(supabase, "posts", (q) => q.eq("status", "published")),
    count(supabase, "enrollments"),
  ]);

  const { data: recentAudit } = await supabase
    .from("audit_logs")
    .select("id, action, entity_type, entity_id, created_at")
    .order("created_at", { ascending: false })
    .limit(12);

  const cards = [
    { label: "Registered users", value: users, href: "/admin/users" },
    { label: "Verified organisations", value: verifiedOrgs, href: "/admin/organisations" },
    { label: "Pending verifications", value: pendingOrgs, href: "/admin/organisations" },
    { label: "Approved datasets", value: approvedDatasets, href: "/admin/datasets" },
    { label: "Datasets in review", value: pendingDatasets, href: "/admin/datasets" },
    { label: "Active competitions", value: openCompetitions, href: "/admin/competitions" },
    { label: "Total submissions", value: submissions, href: "/admin/competitions" },
    { label: "Scored submissions", value: scoredSubmissions, href: "/admin/competitions" },
    { label: "Open reports", value: openReports, href: "/admin/community" },
    { label: "Published posts", value: posts, href: "/community" },
    { label: "Course enrolments", value: enrollments, href: "/learning" },
    { label: "Audit events (recent)", value: recentAudit?.length ?? 0, href: "/admin" },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="rounded-xl border border-slate-200 bg-white shadow-card p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
          >
            <div className="text-2xl font-semibold text-slate-900">
              {formatNumber(card.value)}
            </div>
            <div className="mt-1 text-xs text-slate-500">{card.label}</div>
          </Link>
        ))}
      </div>

      <section>
        <h2 className="text-base font-semibold text-slate-900">Recent audit log</h2>
        <p className="mt-1 text-sm text-slate-600">
          Every privileged action — role changes, moderation decisions, scoring runs
          and verification — is recorded here.
        </p>
        <div className="mt-4 rounded-xl border border-slate-200 bg-white shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Action</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead className="text-right">When</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(recentAudit ?? []).map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>
                    <Badge variant="muted">{entry.action}</Badge>
                  </TableCell>
                  <TableCell className="text-slate-600">
                    {entry.entity_type ?? "—"}
                    {entry.entity_id ? (
                      <span className="ml-1 font-mono text-xs text-slate-400">
                        {String(entry.entity_id).slice(0, 8)}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right text-slate-500">
                    {formatDateTime(entry.created_at)}
                  </TableCell>
                </TableRow>
              ))}
              {(recentAudit ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="py-6 text-center text-sm text-slate-500">
                    No audit events recorded yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
