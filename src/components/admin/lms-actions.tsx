"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Publish/unpublish, visibility and certificate status controls for admins. */
export function CoursePublishToggle({
  courseId,
  isPublished,
}: {
  courseId: string;
  isPublished: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/learning", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "course", id: courseId, isPublished: !isPublished }),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "The change failed.");
        return;
      }
      router.refresh();
    } catch {
      setError("The change failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Button size="sm" variant={isPublished ? "outline" : "default"} onClick={() => void toggle()} disabled={busy}>
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        {isPublished ? "Unpublish" : "Publish"}
      </Button>
      {error ? <p className="mt-1 text-[11px] text-rose-700">{error}</p> : null}
    </div>
  );
}

export function CertificateRevokeButton({
  code,
  status,
}: {
  code: string;
  status: "active" | "revoked";
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/learning", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: "certificate",
          code,
          status: status === "active" ? "revoked" : "active",
        }),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "The change failed.");
        return;
      }
      router.refresh();
    } catch {
      setError("The change failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Button
        size="sm"
        variant={status === "active" ? "ghost" : "outline"}
        onClick={() => void toggle()}
        disabled={busy}
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        {status === "active" ? "Revoke" : "Restore"}
      </Button>
      {error ? <p className="mt-1 text-[11px] text-rose-700">{error}</p> : null}
    </div>
  );
}

export function ReviewModerationButton({
  reviewId,
  isHidden,
}: {
  reviewId: string;
  isHidden: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/learning/reviews", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reviewId, isHidden: !isHidden }),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "The change failed.");
        return;
      }
      router.refresh();
    } catch {
      setError("The change failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Button size="sm" variant="ghost" onClick={() => void toggle()} disabled={busy}>
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        {isHidden ? "Restore" : "Hide"}
      </Button>
      {error ? <p className="mt-1 text-[11px] text-rose-700">{error}</p> : null}
    </div>
  );
}
