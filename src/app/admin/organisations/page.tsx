import type { Metadata } from "next";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createClient } from "@/lib/supabase/server";
import { VerifyActions } from "@/components/admin/actions";
import { organisationCategoryLabel } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import type { Organisation } from "@/lib/types";

export const metadata: Metadata = { title: "Admin · Organisations" };

export const dynamic = "force-dynamic";

export default async function AdminOrganisationsPage() {
  const supabase = createClient()!;
  const [{ data: pendingData }, { data: otherData }] = await Promise.all([
    supabase
      .from("organisations")
      .select("*")
      .eq("verification_status", "pending")
      .order("created_at", { ascending: true }),
    supabase
      .from("organisations")
      .select("*")
      .neq("verification_status", "pending")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const pending = (pendingData ?? []) as Organisation[];
  const others = (otherData ?? []) as Organisation[];

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-semibold text-slate-900">Verification queue</h2>
        <p className="mt-1 text-sm text-slate-600">
          Confirm the organisation exists and the submitter is authorised to
          represent it. Verification is identity review only — never claim it as a
          partnership.
        </p>
        <div className="mt-4 space-y-4">
          {pending.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
              The verification queue is clear.
            </p>
          ) : (
            pending.map((organisation) => (
              <div
                key={organisation.id}
                className="rounded-xl border border-slate-200 bg-white shadow-card p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100">
                        <Building2 className="h-4 w-4 text-emerald-700" />
                      </div>
                      <div>
                        <Link
                          href={`/organisations/${organisation.slug}`}
                          className="text-sm font-semibold text-slate-900 hover:text-emerald-700"
                        >
                          {organisation.name}
                        </Link>
                        <div className="text-xs text-slate-500">
                          {organisationCategoryLabel(organisation.category)} ·{" "}
                          {[organisation.city, organisation.state, organisation.country]
                            .filter(Boolean)
                            .join(", ")}{" "}
                          · Submitted {formatDate(organisation.created_at)}
                        </div>
                      </div>
                    </div>
                    {organisation.description ? (
                      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
                        {organisation.description}
                      </p>
                    ) : null}
                    {organisation.website ? (
                      <a
                        href={organisation.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-block text-xs font-medium text-emerald-700 hover:underline"
                      >
                        {organisation.website}
                      </a>
                    ) : null}
                  </div>
                  <div className="shrink-0 lg:w-72">
                    <VerifyActions organisationId={organisation.id} />
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-slate-900">All organisations</h2>
        <div className="mt-4 rounded-xl border border-slate-200 bg-white shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Organisation</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Submitted</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {others.map((organisation) => (
                <TableRow key={organisation.id}>
                  <TableCell>
                    <Link
                      href={`/organisations/${organisation.slug}`}
                      className="font-medium text-slate-900 hover:text-emerald-700"
                    >
                      {organisation.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm text-slate-600">
                    {organisationCategoryLabel(organisation.category)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        organisation.verification_status === "verified"
                          ? "default"
                          : organisation.verification_status === "rejected"
                            ? "destructive"
                            : "warning"
                      }
                    >
                      {organisation.verification_status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right text-sm text-slate-500">
                    {formatDate(organisation.created_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
