"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, PlayCircle, UserMinus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Enrol, resume or withdraw. Enrolment goes through `/api/learning/enroll`,
 * which calls the `enroll_in_course` database function; the database blocks
 * duplicates and re-checks that the course is open.
 */
export function EnrolButton({
  courseId,
  courseSlug,
  signedIn,
  enrolled,
  status,
  resumeLessonId,
  completed,
}: {
  courseId: string;
  courseSlug: string;
  signedIn: boolean;
  enrolled: boolean;
  status: "active" | "completed" | "withdrawn" | null;
  resumeLessonId: string | null;
  completed: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<"enrol" | "withdraw" | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirming, setConfirming] = React.useState(false);

  async function enrol() {
    if (!signedIn) {
      router.push(`/login?next=/learning/${courseSlug}`);
      return;
    }
    setBusy("enrol");
    setError(null);
    try {
      const response = await fetch("/api/learning/enroll", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ courseId }),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "Enrolment failed.");
        return;
      }
      router.refresh();
    } catch {
      setError("Enrolment failed. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function withdraw() {
    setBusy("withdraw");
    setError(null);
    try {
      const response = await fetch("/api/learning/enroll", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ courseId }),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "Withdrawal failed.");
        return;
      }
      setConfirming(false);
      router.refresh();
    } catch {
      setError("Withdrawal failed. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  if (!signedIn) {
    return (
      <div className="space-y-2">
        <Button asChild className="w-full">
          <Link href={`/login?next=/learning/${courseSlug}`}>Sign in to enrol</Link>
        </Button>
        <p className="text-center text-xs text-slate-500">
          Free account · progress saved across devices
        </p>
      </div>
    );
  }

  if (enrolled && status !== "withdrawn") {
    return (
      <div className="space-y-2">
        <Button asChild className="w-full">
          <Link
            href={
              completed
                ? `/learning/${courseSlug}#assessment`
                : resumeLessonId
                  ? `/learning/${courseSlug}/lessons/${resumeLessonId}`
                  : `/learning/${courseSlug}#curriculum`
            }
          >
            <PlayCircle className="h-4 w-4" />
            {completed ? "Sit the final assessment" : resumeLessonId ? "Resume learning" : "Start learning"}
          </Link>
        </Button>
        {completed ? (
          <p className="flex items-center justify-center gap-1.5 text-center text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" /> Every lesson completed
          </p>
        ) : null}

        {confirming ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs leading-5 text-slate-600">
              Withdrawing keeps your completed lessons but removes this course from your active
              list. You can enrol again at any time.
            </p>
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => void withdraw()} disabled={busy !== null}>
                {busy === "withdraw" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserMinus className="h-3.5 w-3.5" />}
                Withdraw
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                Keep learning
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="w-full text-center text-xs text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline"
          >
            Withdraw from this course
          </button>
        )}

        {error ? (
          <p role="alert" className="text-xs text-rose-700">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Button className="w-full" onClick={() => void enrol()} disabled={busy !== null}>
        {busy === "enrol" ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
        {status === "withdrawn" ? "Enrol again in this course" : "Enrol in this course"}
      </Button>
      <p className="text-center text-xs text-slate-500">Free · learn at your own pace</p>
      {error ? (
        <p role="alert" className="text-xs text-rose-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
