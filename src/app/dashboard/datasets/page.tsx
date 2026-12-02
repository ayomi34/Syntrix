import type { Metadata } from "next";
import Link from "next/link";
import { Database, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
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

export default async function MyDatasetsPage() {
  const session = await requireSession();
  const supabase = createClient();
  const { data } = await supabase!
    .from("datasets")
    .select("*")
    .eq("uploaded_by", session.profile.id)
    .order("created_at", { ascending: false });
  const datasets = (data ?? []) as Dataset[];

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My datasets</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Everything you have uploaded, with moderation status and download
            counts.
          </p>
        </div>
        <Button asChild>
          <Link href="/datasets/new">
            <Plus className="h-4 w-4" />
            Upload dataset
          </Link>
        </Button>
      </div>

      <div className="mt-6">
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
          <div className="rounded-xl border border-slate-200 bg-white shadow-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dataset</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Size</TableHead>
                  <TableHead className="text-right">Downloads</TableHead>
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
                      {dataset.moderation_note ? (
                        <div className="mt-0.5 text-xs text-slate-500">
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
                        {dataset.status === "approved"
                          ? "Published"
                          : dataset.status === "pending"
                            ? "In review"
                            : dataset.status}
                      </Badge>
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
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
