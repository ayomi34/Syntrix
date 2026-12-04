"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageSquare, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { ratingDistribution } from "@/lib/learning";

export type ReviewRow = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  created_at: string;
  updated_at: string;
  profile_id: string;
  author: { full_name: string; username: string; avatar_url: string | null } | null;
};

function Stars({
  value,
  onChange,
  size = "h-5 w-5",
}: {
  value: number;
  onChange?: (rating: number) => void;
  size?: string;
}) {
  const [hover, setHover] = React.useState(0);
  const shown = hover || value;

  return (
    <div className="flex items-center gap-0.5" role={onChange ? "radiogroup" : undefined} aria-label="Rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={!onChange}
          role={onChange ? "radio" : undefined}
          aria-checked={onChange ? value === star : undefined}
          aria-label={`${star} star${star === 1 ? "" : "s"}`}
          onMouseEnter={() => onChange && setHover(star)}
          onMouseLeave={() => onChange && setHover(0)}
          onClick={() => onChange?.(star)}
          className={cn(onChange && "cursor-pointer", !onChange && "cursor-default")}
        >
          <Star
            className={cn(
              size,
              star <= shown ? "fill-amber-400 text-amber-400" : "text-slate-300",
              onChange && "transition-transform hover:scale-110"
            )}
          />
        </button>
      ))}
    </div>
  );
}

export function CourseReviews({
  courseId,
  courseTitle,
  reviews,
  average,
  eligible,
  ownReviewId,
  signedIn,
  authorName,
}: {
  courseId: string;
  courseTitle: string;
  reviews: ReviewRow[];
  average: number;
  eligible: boolean;
  ownReviewId: string | null;
  signedIn: boolean;
  authorName: string;
}) {
  const router = useRouter();
  const own = reviews.find((review) => review.id === ownReviewId) ?? null;
  const [rating, setRating] = React.useState(own?.rating ?? 0);
  const [title, setTitle] = React.useState(own?.title ?? "");
  const [body, setBody] = React.useState(own?.body ?? "");
  const [editing, setEditing] = React.useState(!own);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const distribution = ratingDistribution(reviews.map((review) => review.rating));

  async function save() {
    if (rating < 1) {
      setError("Choose a star rating first.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/learning/reviews", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ courseId, rating, title, body }),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "The review could not be saved.");
        return;
      }
      setEditing(false);
      setNotice(own ? "Your review was updated." : "Thanks. Your review is published.");
      router.refresh();
    } catch {
      setError("The review could not be saved. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!own) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/learning/reviews", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reviewId: own.id }),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "The review could not be deleted.");
        return;
      }
      setRating(0);
      setTitle("");
      setBody("");
      setEditing(true);
      setNotice("Your review was deleted.");
      router.refresh();
    } catch {
      setError("The review could not be deleted. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="reviews"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
      aria-labelledby="reviews-heading"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="reviews-heading" className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <MessageSquare className="h-4 w-4 text-emerald-600" />
          Ratings and reviews
        </h2>
        {reviews.length > 0 ? (
          <div className="flex items-center gap-2">
            <Stars value={Math.round(average)} size="h-3.5 w-3.5" />
            <span className="text-sm font-semibold text-slate-900">{average.toFixed(1)}</span>
            <span className="text-xs text-slate-500">({reviews.length})</span>
          </div>
        ) : null}
      </div>

      {reviews.length > 0 ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-[auto,1fr] sm:items-center">
          <div className="text-center sm:pr-6 sm:text-left">
            <p className="text-4xl font-semibold text-slate-900">{average.toFixed(1)}</p>
            <Stars value={Math.round(average)} size="h-4 w-4" />
            <p className="mt-1 text-xs text-slate-500">
              {reviews.length} review{reviews.length === 1 ? "" : "s"}
            </p>
          </div>
          <ul className="space-y-1">
            {distribution.map((row) => (
              <li key={row.star} className="flex items-center gap-2 text-xs text-slate-500">
                <span className="w-8 shrink-0">{row.star}★</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <span className="block h-full rounded-full bg-amber-400" style={{ width: `${row.pct}%` }} />
                </span>
                <span className="w-8 shrink-0 text-right">{row.count}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-500">
          No reviews yet. Learners who enrol can rate this course once they get started.
        </p>
      )}

      {/* Review form */}
      <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
        {!signedIn ? (
          <p className="text-sm text-slate-600">Sign in and enrol to review this course.</p>
        ) : own && !editing ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-slate-900">Your review</p>
              <div className="mt-1 flex items-center gap-2">
                <Stars value={own.rating} size="h-3.5 w-3.5" />
                <span className="text-xs text-slate-500">Updated {formatDate(own.updated_at)}</span>
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                Edit
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void remove()} disabled={busy}>
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Delete
              </Button>
            </div>
          </div>
        ) : !eligible ? (
          <p className="text-sm text-slate-600">
            Only enrolled learners can review {courseTitle}. Enrol to share your experience.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm font-medium text-slate-900">
              {own ? "Edit your review" : "Share your experience"}
            </p>
            <div className="flex items-center gap-2">
              <Stars value={rating} onChange={setRating} />
              <span className="text-xs text-slate-500">
                {rating > 0 ? `${rating} star${rating === 1 ? "" : "s"}` : "Select a rating"}
              </span>
            </div>
            <div>
              <label htmlFor="review-title" className="text-xs font-medium text-slate-600">
                Headline (optional)
              </label>
              <input
                id="review-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={120}
                placeholder={`What stood out about ${courseTitle}?`}
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label htmlFor="review-body" className="text-xs font-medium text-slate-600">
                Your review (optional)
              </label>
              <textarea
                id="review-body"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                maxLength={4000}
                rows={4}
                placeholder={`How was ${courseTitle} for you, ${authorName.split(" ")[0] || "learner"}?`}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void save()} disabled={busy || rating < 1}>
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Star className="h-3.5 w-3.5" />}
                {own ? "Update review" : "Publish review"}
              </Button>
              {own ? (
                <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              ) : null}
            </div>
            {error ? (
              <p role="alert" className="text-xs text-rose-700">
                {error}
              </p>
            ) : null}
          </div>
        )}

        {notice ? <p className="mt-2 text-xs font-medium text-emerald-700">{notice}</p> : null}
        {error && !eligible ? <p className="mt-2 text-xs text-rose-700">{error}</p> : null}
      </div>

      {reviews.length > 0 ? (
        <ul className="mt-5 space-y-4">
          {reviews.map((review) => (
            <li key={review.id} className="border-t border-slate-100 pt-4 first:border-0 first:pt-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                    {review.author?.full_name ?? "SYNTRIX learner"}
                    {review.id === ownReviewId ? <Badge variant="muted">You</Badge> : null}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <Stars value={review.rating} size="h-3.5 w-3.5" />
                    <span className="text-[11px] text-slate-400">{formatDate(review.created_at)}</span>
                  </div>
                </div>
              </div>
              {review.title ? (
                <p className="mt-2 text-sm font-medium text-slate-800">{review.title}</p>
              ) : null}
              {review.body ? (
                <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{review.body}</p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
