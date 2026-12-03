"use client";

import * as React from "react";
import { Download, FileJson, FileSpreadsheet, FileText, Loader2, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * Dataset export.
 *
 * Every format is produced by the server from the file that was actually
 * uploaded, so a member receives the same bytes an API client would. The
 * conversion happens in `/api/datasets/[id]/export`.
 */

type Format = "csv" | "xlsx" | "json" | "zip";

const FORMATS: {
  key: Format;
  label: string;
  description: string;
  icon: typeof FileText;
}[] = [
  {
    key: "csv",
    label: "CSV",
    description: "Comma separated values, one row per record",
    icon: FileText,
  },
  {
    key: "xlsx",
    label: "Excel workbook",
    description: "A spreadsheet with the same columns",
    icon: FileSpreadsheet,
  },
  {
    key: "json",
    label: "JSON",
    description: "An array of records, ready to parse",
    icon: FileJson,
  },
  {
    key: "zip",
    label: "ZIP archive",
    description: "The CSV and the JSON together, with a readme",
    icon: Package,
  },
];

export function DatasetExportMenu({
  datasetId,
  sourceUrl,
  hasFile,
  isCatalogueEntry,
  disabled = false,
}: {
  datasetId: string;
  sourceUrl: string | null;
  hasFile: boolean;
  isCatalogueEntry: boolean;
  disabled?: boolean;
}) {
  const [loading, setLoading] = React.useState<Format | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  if (isCatalogueEntry || !hasFile) {
    if (sourceUrl) {
      return (
        <Button asChild>
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
            Open publisher&apos;s page
          </a>
        </Button>
      );
    }
    return (
      <Button disabled title="No downloadable file is attached to this catalogue entry">
        <Download className="h-4 w-4" />
        No file attached
      </Button>
    );
  }

  async function download(format: Format) {
    setLoading(format);
    setError(null);
    try {
      const response = await fetch(
        `/api/datasets/${datasetId}/export?format=${format}`
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.message ?? "The export could not be prepared.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `dataset.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The export could not be prepared.");
    } finally {
      setLoading(null);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button disabled={disabled || loading !== null}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Preparing {loading.toUpperCase()}...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Download dataset
              </>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          <DropdownMenuLabel>Choose a format</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {FORMATS.map((format) => (
            <DropdownMenuItem
              key={format.key}
              onSelect={(event) => {
                event.preventDefault();
                void download(format.key);
              }}
              className="cursor-pointer items-start gap-3 py-2"
            >
              <format.icon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-900">
                  {format.label}
                </span>
                <span className="block text-xs leading-5 text-slate-500">
                  {format.description}
                </span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {error ? (
        <span role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </span>
      ) : null}
    </span>
  );
}
