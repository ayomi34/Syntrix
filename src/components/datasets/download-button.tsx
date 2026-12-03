"use client";

import * as React from "react";
import { Download, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Starts a dataset download.
 *
 * The request goes to the server route, which counts the download and then
 * redirects to a short-lived signed URL. The count is therefore made by the
 * platform when the file is served, not by the browser on its own.
 */
export function DatasetDownloadButton({
  datasetId,
  sourceUrl,
  hasFile,
  isCatalogueEntry,
}: {
  datasetId: string;
  sourceUrl: string | null;
  hasFile: boolean;
  isCatalogueEntry: boolean;
}) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (isCatalogueEntry || !hasFile) {
    if (sourceUrl) {
      return (
        <Button asChild>
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-4 w-4" />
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

  async function handleDownload() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/datasets/${datasetId}/download`);
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.message ?? "The download could not be started.");
      }
      const { url } = await response.json();
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The download could not be started.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button onClick={handleDownload} disabled={loading}>
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Preparing download...
          </>
        ) : (
          <>
            <Download className="h-4 w-4" />
            Download dataset
          </>
        )}
      </Button>
      {error ? (
        <span role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </span>
      ) : null}
    </span>
  );
}
