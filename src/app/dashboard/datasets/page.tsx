import type { Metadata } from "next";
import Link from "next/link";
import { Database, Download, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { AccountHeader } from "@/components/dashboard/account-header";
import { AccountPanel } from "@/components/dashboard/account-panel";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatFileSize, formatNumber } from "@/lib/format";
import type { Dataset } from "@/lib/types";

export const metadata: Metadata = { title: "My datasets" };

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  approved: "Published",
  pending: "In review",
  draft: "Draft",
  rejected: "Rejected",
};

export default async function MyDatasetsPage() {
  const session = await requireSession();
  const supabase = createClient();
  const { data } = await supabase!
    .from("datasets")
    .select("*")
    .eq("uploaded_by", session.profile.id)
    .order("created_at", { ascending: false });
  const datasets = (data ?? []) as Dataset[];

  const published = datasets.filter((d) => d.status === "approved").length;
  const inReview = datasets.filter((d) => d.status === "pending").length;
  const totalDownloads = datasets.reduce((sum, d) => sum + (d.download_count ?? 0), 0);

  return (
    <div className="space-y-6">
      <AccountHeader
        eyebrow="Your work"
        title="My datasets"
        description="Everything you have uploaded, with moderation status, file size and real download counts."
        actions={
          <Button asChild size="sm">
            <Link href="/datasets/new">
              <Plus className="h-4 w-4" />
              Upload dataset
            </Link>
          </Button>
        }
      />

      {datasets.length === 0 ? (
        <EmptyState
          icon={Database}
          title="You have not uploaded any datasets"
          description="Share data you have the right to distribute — Nigerian datasets power competitions, research and learning across the platform."
          action={
            <Button asChild>
              <Link href="/datasets/new">Upload your first dataset</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                Published
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{published}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                In review
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{inReview}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                Downloads
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {formatNumber(totalDownloads)}
              </p>
            </div>
          </div>

          <AccountPanel
            title="Uploads"
            description={`${datasets.length} dataset${datasets.length === 1 ? "" : "s"} on your account.`}
            icon={<Database className="h-4 w-4 text-emerald-600" />}
            bodyClassName="p-0"
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dataset</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">
                    Size
                  </TableHead>
                  <TableHead className="text-right">
                    <span className="inline-flex items-center gap-1">
                      <Download className="h-3.5 w-3.5" />
                      Downloads
                    </span>
                  </TableHead>
                  <TableHead className="text-right">Uploaded</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {datasets.map((dataset) => (
                  <TableRow key={dataset.id}>
                    <TableCell>
                      <Link
                        href={`/datasets/${dataset.slug}`}
                        className="font-medium text-slate-900 hover:text-emerald-700"
                      >
                        {dataset.title}
                      </Link>
                      <div className="mt-0.5 max-w-xs truncate text-xs text-slate-500">
                        {dataset.source_name}
                      </div>
                      {dataset.moderation_note ? (
                        <div className="mt-1 max-w-xs text-xs text-slate-500">
                          {dataset.moderation_note}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          dataset.status === "approved"
                            ? "default"
                            : dataset.status === "rejected"
                              ? "destructive"
                              : "warning"
                        }
                      >
                        {STATUS_LABEL[dataset.status] ?? dataset.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden text-right text-slate-600 sm:table-cell">
                      {formatFileSize(dataset.file_size)}
                    </TableCell>
                    <TableCell className="text-right text-slate-600">
                      {formatNumber(dataset.download_count)}
                    </TableCell>
                    <TableCell className="text-right text-slate-500">
                      {formatDate(dataset.created_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </AccountPanel>
        </>
      )}
    </div>
  );
}
