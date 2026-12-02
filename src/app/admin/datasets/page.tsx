import type { Metadata } from "next";
import Link from "next/link";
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
import { DatasetModeration } from "@/components/admin/actions";
import { datasetCategoryLabel } from "@/lib/constants";
import { formatDate, formatFileSize } from "@/lib/format";
import type { Dataset } from "@/lib/types";

export const metadata: Metadata = { title: "Admin · Datasets" };

export const dynamic = "force-dynamic";

export default async function AdminDatasetsPage({
  searchParams,
}: {
  searchParams: { status?: string };
}) {
  const supabase = createClient()!;
  const status = searchParams.status ?? "pending";

  const { data } = await supabase
    .from("datasets")
    .select("*")
    .eq("status", status)
    .order("created_at", { ascending: true })
    .limit(50);
  const datasets = (data ?? []) as Dataset[];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Dataset moderation</h2>
          <p className="mt-1 text-sm text-slate-600">
            Review uploads for lawful sharing, honest attribution and data quality
            before publishing.
          </p>
        </div>
        <nav className="flex gap-2" aria-label="Filter datasets">
          {["pending", "approved", "rejected"].map((value) => (
            <Link
              key={value}
              href={`/admin/datasets?status=${value}`}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${
                status === value
                  ? "bg-emerald-100 text-emerald-800"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {value.charAt(0).toUpperCase() + value.slice(1)}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mt-6 space-y-4">
        {datasets.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
            No {status} datasets.
          </p>
        ) : (
          datasets.map((dataset) => (
            <div key={dataset.id} className="rounded-xl border border-slate-200 bg-white shadow-card p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="muted">{datasetCategoryLabel(dataset.category)}</Badge>
                    {dataset.is_catalogue_entry ? (
                      <Badge variant="info">Catalogue entry</Badge>
                    ) : (
                      <Badge>Community upload</Badge>
                    )}
                    <Badge variant={dataset.status === "approved" ? "default" : "warning"}>
                      {dataset.status}
                    </Badge>
                  </div>
                  <Link
                    href={`/datasets/${dataset.slug}`}
                    className="mt-2 block text-sm font-semibold text-slate-900 hover:text-emerald-700"
                  >
                    {dataset.title}
                  </Link>
                  <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600">
                    {dataset.description}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span>Source: {dataset.source_name}</span>
                    <span>Licence: {dataset.licence}</span>
                    <span>Coverage: {dataset.geographic_coverage}</span>
                    <span>
                      {dataset.file_format ?? "No file"} ·{" "}
                      {formatFileSize(dataset.file_size)}
                    </span>
                    <span>Uploaded {formatDate(dataset.created_at)}</span>
                  </div>
                </div>
                {dataset.status !== "approved" && !dataset.is_catalogue_entry ? (
                  <div className="shrink-0 lg:w-72">
                    <DatasetModeration
                      datasetId={dataset.id}
                      uploaderId={dataset.uploaded_by}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
