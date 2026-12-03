"use client";

import * as React from "react";
import { Bookmark, BookmarkCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

/**
 * Saves a dataset to the member's saved list.
 *
 * The bookmark row is private to its owner by row-level security, so a
 * member can only ever see and change their own.
 */
export function BookmarkButton({
  datasetId,
  initialBookmarked,
}: {
  datasetId: string;
  initialBookmarked: boolean;
}) {
  const [bookmarked, setBookmarked] = React.useState(initialBookmarked);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function toggle() {
    if (!isSupabaseConfigured()) {
      setError("Sign in to save datasets.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data: authData } = await supabase.auth.getUser();
      const userId = authData.user?.id;
      if (!userId) {
        setError("Sign in to save datasets.");
        return;
      }

      if (bookmarked) {
        const { error: removeError } = await supabase
          .from("dataset_bookmarks")
          .delete()
          .eq("dataset_id", datasetId)
          .eq("profile_id", userId);
        if (removeError) throw removeError;
        setBookmarked(false);
      } else {
        const { error: addError } = await supabase
          .from("dataset_bookmarks")
          .insert({ dataset_id: datasetId, profile_id: userId });
        if (addError) throw addError;
        setBookmarked(true);
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "The bookmark could not be saved."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant={bookmarked ? "secondary" : "outline"}
        size="sm"
        onClick={toggle}
        disabled={busy}
        aria-pressed={bookmarked}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : bookmarked ? (
          <BookmarkCheck className="h-4 w-4 text-emerald-700" />
        ) : (
          <Bookmark className="h-4 w-4" />
        )}
        {bookmarked ? "Saved" : "Save for later"}
      </Button>
      {error ? (
        <span role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </span>
      ) : null}
    </span>
  );
}
