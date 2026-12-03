"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

/**
 * The actions a member has on their own datasets: submit a draft for
 * review, and switch a dataset between public and private.
 *
 * The submit goes through the server route, which calls the database
 * function that owns the transition; the visibility switch is a plain
 * update, and the database refuses to let a member change anything else.
 */
export function DatasetActions({
  datasetId,
  status,
  visibility,
}: {
  datasetId: string;
  status: string;
  visibility: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const canSubmit = status === "draft" || status === "rejected";
  const isPrivate = visibility === "private";

  async function submitForReview() {
    setBusy("submit");
    setError(null);
    try {
      const response = await fetch(`/api/datasets/${datasetId}/submit`, {
        method: "POST",
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.message ?? "The dataset could not be submitted.");
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The dataset could not be submitted.");
    } finally {
      setBusy(null);
    }
  }

  async function toggleVisibility() {
    setBusy("visibility");
    setError(null);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from("datasets")
        .update({ visibility: isPrivate ? "public" : "private" })
        .eq("id", datasetId);
      if (updateError) throw updateError;
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "The visibility could not be changed."
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span className="flex flex-wrap items-center gap-1.5">
        {canSubmit ? (
          <Button
            size="sm"
            variant="outline"
            disabled={busy !== null}
            onClick={() => void submitForReview()}
          >
            {busy === "submit" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Submit for review
          </Button>
        ) : null}
        {status === "approved" ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy !== null}
            onClick={() => void toggleVisibility()}
          >
            {busy === "visibility" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isPrivate ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" />
            )}
            {isPrivate ? "Make public" : "Make private"}
          </Button>
        ) : null}
      </span>
      {error ? (
        <span role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </span>
      ) : null}
    </span>
  );
}
