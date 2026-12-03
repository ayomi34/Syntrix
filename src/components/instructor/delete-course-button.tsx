"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Deleting a course is refused by the database as soon as any learner has
 * enrolled; the instructor is told to unpublish instead.
 */
export function DeleteCourseButton({ courseId, courseTitle }: { courseId: string; courseTitle: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/instructor/courses", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: courseId }),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "The course could not be deleted.");
        return;
      }
      router.push("/instructor");
      router.refresh();
    } catch {
      setError("The course could not be deleted. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
        Delete course
      </Button>
    );
  }

  return (
    <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
      <p className="text-xs leading-5 text-rose-900">
        Delete “{courseTitle}”? Courses with enrolled students cannot be deleted — unpublish them
        instead. This cannot be undone.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => void remove()} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          Delete permanently
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
          Cancel
        </Button>
        <Link href={`/learning/${""}`} className="hidden" aria-hidden />
      </div>
      {error ? (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-rose-800">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
