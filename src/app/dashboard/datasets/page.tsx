import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock, Database, Download, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { AccountHeader } from "@/components/dashboard/account-header";
import { AccountPanel } from "@/components/dashboard/account-panel";
import { AccountStat } from "@/components/dashboard/account-stat";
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
import { DatasetActions } from "./dataset-actions";

export const metadata: Metadata = { title: "My datasets" };

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  approved: "Published",
  pending: "In review",
  draft: "Draft",
  rejected: "Rejected",
};

function statusVariant(status: string) {
  if (status === "approved") return "default" as const;
  if (status === "rejected") return "destructive" as const;
  return "warning" as const;
}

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
    <div className="space-y-5 sm:space-y-6">
      <AccountHeader
        eyebrow="Your work"
        title="My datasets"
        description="Everything you have uploaded, with moderation status, file size and real download counts."
        actions={
          <Button asChild size="sm" className="w-full sm:w-auto">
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
          description="Share data you have the right to distribute. Nigerian datasets power competitions, research and learning across the platform."
          action={
            <Button asChild>
              <Link href="/datasets/new">Upload your first dataset</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-3 sm:gap-3">
            <AccountStat
              label="Published"
              value={formatNumber(published)}
              icon={CheckCircle2}
            />
            <AccountStat
              label="In review"
              value={formatNumber(inReview)}
              icon={Clock}
            />
            <AccountStat
              label="Downloads"
              value={formatNumber(totalDownloads)}
              icon={Download}
            />
          </div>

          <AccountPanel
            title="Uploads"
            description={`${datasets.length} dataset${datasets.length === 1 ? "" : "s"} on your account.`}
            icon={<Database className="h-4 w-4 text-emerald-600" />}
            bodyClassName="p-0"
          >
            {/* Phones: a card per dataset — no sideways scrolling. */}
            <ul className="divide-y divide-slate-100 lg:hidden">
              {datasets.map((dataset) => (
                <li key={dataset.id}>
                  <Link
                    href={`/datasets/${dataset.slug}`}
                    className="block px-4 py-4 transition-colors hover:bg-slate-50"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold leading-6 text-slate-900">
                        {dataset.title}
                      </p>
                      <Badge variant={statusVariant(dataset.status)}>
                        {STATUS_LABEL[dataset.status] ?? dataset.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      {dataset.source_name}
                    </p>
                    {dataset.moderation_note ? (
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        {dataset.moderation_note}
                      </p>
                    ) : null}
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>{formatFileSize(dataset.file_size)}</span>
                      <span className="inline-flex items-center gap-1">
                        <Download className="h-3.5 w-3.5" />
                        {formatNumber(dataset.download_count)}
                      </span>
                      <span>{formatDate(dataset.created_at)}</span>
                      {dataset.visibility === "private" ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                          Private
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2">
                      <DatasetActions
                        datasetId={dataset.id}
                        status={dataset.status}
                        visibility={dataset.visibility ?? "public"}
                      />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>

            {/* Tablet and up: the full table. */}
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dataset</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Size</TableHead>
                    <TableHead className="text-right">
                      <span className="inline-flex items-center gap-1">
                        <Download className="h-3.5 w-3.5" />
                        Downloads
                      </span>
                    </TableHead>
                    <TableHead className="text-right">Uploaded</TableHead>
                    <TableHead>Actions</TableHead>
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
                        <Badge variant={statusVariant(dataset.status)}>
                          {STATUS_LABEL[dataset.status] ?? dataset.status}
                        </Badge>
                        {dataset.visibility === "private" ? (
                          <div className="mt-1 text-xs text-slate-500">Private</div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right text-slate-600">
                        {formatFileSize(dataset.file_size)}
                      </TableCell>
                      <TableCell className="text-right text-slate-600">
                        {formatNumber(dataset.download_count)}
                      </TableCell>
                      <TableCell className="text-right text-slate-500">
                        {formatDate(dataset.created_at)}
                      </TableCell>
                      <TableCell>
                        <DatasetActions
                          datasetId={dataset.id}
                          status={dataset.status}
                          visibility={dataset.visibility ?? "public"}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </AccountPanel>
        </>
      )}
    </div>
  );
}
