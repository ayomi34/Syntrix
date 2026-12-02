"use client";

import * as React from "react";
import { Download, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function DatasetDownloadButton({
  datasetId,
  fileUrl,
  sourceUrl,
  hasFile,
  isCatalogueEntry,
}: {
  datasetId: string;
  fileUrl: string | null;
  sourceUrl: string | null;
  hasFile: boolean;
  isCatalogueEntry: boolean;
}) {
  const [loading, setLoading] = React.useState(false);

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
    if (!fileUrl) return;
    setLoading(true);
    try {
      if (isSupabaseConfigured()) {
        const supabase = createClient();
        // Record the download for the real counter, then serve the file.
        await supabase.rpc("record_dataset_download", { dataset_id: datasetId });
      }
      window.open(fileUrl, "_blank", "noopener,noreferrer");
    } finally {
      setLoading(false);
    }
  }

  return (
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
  );
}
