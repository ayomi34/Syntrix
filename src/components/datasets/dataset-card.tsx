import Link from "next/link";
import { Download, ExternalLink, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Dataset } from "@/lib/types";
import { datasetCategoryLabel } from "@/lib/constants";
import { formatDate, formatFileSize, formatNumber } from "@/lib/format";
import { truncate } from "@/lib/utils";

export function DatasetCard({ dataset }: { dataset: Dataset }) {
  return (
    <article className="flex flex-col rounded-lg border border-slate-200 bg-white p-5 transition-colors hover:border-emerald-300">
      <div className="flex items-start justify-between gap-2">
        <Badge variant="muted">{datasetCategoryLabel(dataset.category)}</Badge>
        {dataset.is_catalogue_entry ? (
          <Badge variant="info">Catalogue entry</Badge>
        ) : (
          <Badge>Community upload</Badge>
        )}
      </div>
      <h3 className="mt-3 text-[15px] font-semibold leading-snug text-slate-900">
        <Link href={`/datasets/${dataset.slug}`} className="hover:text-emerald-700">
          {dataset.title}
        </Link>
      </h3>
      <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">
        {truncate(dataset.description, 150)}
      </p>
      <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <div className="flex items-center gap-1.5">
          <ExternalLink className="h-3.5 w-3.5" />
          <span className="truncate">{dataset.source_name}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5" />
          <span className="truncate">{dataset.geographic_coverage}</span>
        </div>
        <div className="flex items-center justify-between">
          <span>Added {formatDate(dataset.created_at)}</span>
          <span className="inline-flex items-center gap-1">
            <Download className="h-3.5 w-3.5" />
            {formatNumber(dataset.download_count)}
            {dataset.file_size ? ` · ${formatFileSize(dataset.file_size)}` : ""}
          </span>
        </div>
      </div>
    </article>
  );
}
