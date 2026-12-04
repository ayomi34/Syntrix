"use client";

import * as React from "react";
import { Loader2, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { formatDate, formatNumber } from "@/lib/format";
import type { DatasetReview } from "@/lib/types";

/**
 * The rating and review panel for a dataset.
 *
 * Every number shown is the real average and real count from the
 * `dataset_ratings` table, and the reviews are the real rows from
 * `dataset_reviews`. A member rates and reviews through the row-level
 * security policies on those tables, so the write is authorised by the
 * database rather than by the interface.
 */
export function DatasetRatings({
  datasetId,
  averageRating,
  ratingCount,
  initialReviews,
  canRate,
}: {
  datasetId: string;
  averageRating: number | null;
  ratingCount: number;
  initialReviews: (DatasetReview & { author?: { username: string; full_name: string | null } })[];
  canRate: boolean;
}) {
  const supabase = React.useMemo(
    () => (isSupabaseConfigured() ? createClient() : null),
    []
  );
  const [myRating, setMyRating] = React.useState<number | null>(null);
  const [reviews, setReviews] = React.useState(initialReviews);
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [hovered, setHovered] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from("dataset_ratings")
        .select("rating")
        .eq("dataset_id", datasetId)
        .eq("profile_id", (await supabase.auth.getUser()).data.user?.id ?? "");
      if (cancelled || !data || data.length === 0) return;
      setMyRating(data[0].rating);
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, datasetId]);

  async function submitRating(value: number) {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    try {
      const { data: authData } = await supabase.auth.getUser();
      const userId = authData.user?.id;
      if (!userId) {
        setError("Sign in to rate this dataset.");
        return;
      }
      const { error: upsertError } = await supabase
        .from("dataset_ratings")
        .upsert(
          { dataset_id: datasetId, profile_id: userId, rating: value },
          { onConflict: "dataset_id,profile_id" }
        );
      if (upsertError) throw upsertError;
      setMyRating(value);
      setMessage("Your rating has been saved.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Your rating could not be saved."
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitReview(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const trimmed = body.trim();
      if (trimmed.length < 20) {
        setError("Please write at least 20 characters so the review is useful.");
        return;
      }
      const { data: authData } = await supabase.auth.getUser();
      const userId = authData.user?.id;
      if (!userId) {
        setError("Sign in to review this dataset.");
        return;
      }
      const { error: insertError } = await supabase
        .from("dataset_reviews")
        .upsert(
          { dataset_id: datasetId, profile_id: userId, body: trimmed },
          { onConflict: "dataset_id,profile_id" }
        );
      if (insertError) throw insertError;

      const { data: refreshed } = await supabase
        .from("dataset_reviews")
        .select(
          "id, dataset_id, profile_id, body, status, created_at, updated_at, profiles(username, full_name)"
        )
        .eq("dataset_id", datasetId)
        .eq("status", "published")
        .order("created_at", { ascending: false });

      setBody("");
      setMessage("Your review has been published.");
      if (refreshed) {
        setReviews(
          refreshed.map((row) => ({
            id: row.id,
            dataset_id: row.dataset_id,
            profile_id: row.profile_id,
            body: row.body,
            status: row.status,
            created_at: row.created_at,
            updated_at: row.updated_at,
            author: Array.isArray(row.profiles)
              ? row.profiles[0]
              : (row.profiles as unknown as { username: string; full_name: string | null }),
          }))
        );
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Your review could not be published."
      );
    } finally {
      setBusy(false);
    }
  }

  const stars = [1, 2, 3, 4, 5];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2">
          <span className="text-3xl font-semibold text-slate-900">
            {averageRating === null ? "None" : averageRating.toFixed(1)}
          </span>
          <div>
            <div className="flex items-center gap-0.5" aria-hidden="true">
              {stars.map((star) => (
                <Star
                  key={star}
                  className={
                    star <= Math.round(averageRating ?? 0)
                      ? "h-4 w-4 fill-amber-400 text-amber-400"
                      : "h-4 w-4 text-slate-300"
                  }
                />
              ))}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {formatNumber(ratingCount)}{" "}
              {ratingCount === 1 ? "rating" : "ratings"}
            </p>
          </div>
        </div>

        {canRate ? (
          <div className="ml-auto flex items-center gap-3">
            <span className="text-sm text-slate-600">Your rating</span>
            <div className="flex items-center gap-0.5" role="radiogroup" aria-label="Your rating">
              {stars.map((star) => (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={myRating === star}
                  aria-label={`${star} star${star === 1 ? "" : "s"}`}
                  disabled={busy}
                  onMouseEnter={() => setHovered(star)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => void submitRating(star)}
                  className="rounded p-0.5 transition-transform hover:scale-110 disabled:opacity-50"
                >
                  <Star
                    className={
                      star <= (hovered ?? myRating ?? 0)
                        ? "h-6 w-6 fill-amber-400 text-amber-400"
                        : "h-6 w-6 text-slate-300"
                    }
                  />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {canRate ? (
        <form onSubmit={submitReview} className="rounded-xl border border-slate-200 bg-white p-5">
          <label htmlFor="dataset-review" className="text-sm font-semibold text-slate-900">
            Write a review
          </label>
          <p className="mt-1 text-xs text-slate-500">
            Tell other members what this data is good for, and where it falls short.
          </p>
          <Textarea
            id="dataset-review"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={4}
            maxLength={4000}
            placeholder="What did you build with this data? What should someone check before using it?"
            className="mt-3"
          />
          <div className="mt-3 flex items-center gap-3">
            <Button type="submit" size="sm" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Publish review
            </Button>
            <span className="text-xs text-slate-400">{body.trim().length}/4000</span>
          </div>
        </form>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm font-medium text-rose-600">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="text-sm font-medium text-emerald-700">
          {message}
        </p>
      ) : null}

      <div>
        <h3 className="text-sm font-semibold text-slate-900">
          Reviews {reviews.length > 0 ? `(${reviews.length})` : ""}
        </h3>
        {reviews.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            No reviews yet. Be the first to write one.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {reviews.map((review) => (
              <li
                key={review.id}
                className="rounded-lg border border-slate-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">
                    {review.author?.full_name || review.author?.username || "Member"}
                  </p>
                  <time
                    dateTime={review.created_at}
                    className="text-xs text-slate-400"
                  >
                    {formatDate(review.created_at)}
                  </time>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                  {review.body}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
