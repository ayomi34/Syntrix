"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { USER_ROLES } from "@/lib/constants";

async function adminUpdate(
  table: string,
  values: Record<string, unknown>,
  match: Record<string, string>,
  auditAction: string,
  entityId: string
): Promise<string | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "Your session has expired. Sign in again.";

  const { error } = await supabase.from(table).update(values).match(match);
  if (error) return error.message;

  await supabase.from("audit_logs").insert({
    actor_id: user.id,
    action: auditAction,
    entity_type: table,
    entity_id: entityId,
    metadata: values,
  });
  return null;
}

/* ── Role assignment (users table) ─────────────────────────────────────── */

export function RoleSelect({
  profileId,
  currentRole,
  isSuperAdmin,
}: {
  profileId: string;
  currentRole: string;
  isSuperAdmin: boolean;
}) {
  const router = useRouter();
  const [role, setRole] = React.useState(currentRole);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (!isSupabaseConfigured()) return null;

  const assignable = USER_ROLES.filter(
    (item) => isSuperAdmin || item.key !== "super_admin"
  );

  async function save() {
    setBusy(true);
    setError(null);
    const failure = await adminUpdate(
      "profiles",
      { role },
      { id: profileId },
      "admin.role_change",
      profileId
    );
    if (failure) setError(failure);
    else router.refresh();
    setBusy(false);
  }

  return (
    <div className="flex items-center gap-2">
      <Select
        aria-label="Role"
        value={role}
        onChange={(e) => setRole(e.target.value)}
        className="h-8 w-40 text-xs"
      >
        {assignable.map((item) => (
          <option key={item.key} value={item.key}>
            {item.label}
          </option>
        ))}
      </Select>
      <Button size="sm" variant="outline" onClick={save} disabled={busy || role === currentRole}>
        {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
      </Button>
      {error ? <span className="text-xs font-medium text-emerald-800">{error}</span> : null}
    </div>
  );
}

/* ── Organisation verification ─────────────────────────────────────────── */

export function VerifyActions({ organisationId }: { organisationId: string }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  if (!isSupabaseConfigured()) return null;

  async function decide(status: "verified" | "rejected") {
    setBusy(status);
    setError(null);
    const failure = await adminUpdate(
      "organisations",
      {
        verification_status: status,
        verification_note: note || null,
        verified_at: status === "verified" ? new Date().toISOString() : null,
      },
      { id: organisationId },
      `admin.organisation_${status}`,
      organisationId
    );
    if (failure) {
      setError(failure);
      setBusy(null);
      return;
    }

    // Notify the submitting member.
    const supabase = createClient();
    const { data: org } = await supabase
      .from("organisations")
      .select("submitted_by, name")
      .eq("id", organisationId)
      .single();
    if (org?.submitted_by) {
      await supabase.rpc("send_notification", {
        target: org.submitted_by,
        title:
          status === "verified"
            ? `Organisation verified: ${org.name}`
            : `Verification decision for ${org.name}`,
        body:
          status === "verified"
            ? "Your organisation is now verified on SYNTRIX. Verified organisations can publish competitions and share datasets."
            : `Your verification request was not approved. ${note || "Contact support for details."}`,
        link: "/organisations",
      });
    }
    router.refresh();
    setBusy(null);
  }

  return (
    <div className="space-y-2">
      <Textarea
        aria-label="Verification note"
        rows={2}
        placeholder="Optional note (shared with the submitter on rejection)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="text-xs"
      />
      <div className="flex gap-2">
        <Button size="sm" onClick={() => decide("verified")} disabled={busy !== null}>
          {busy === "verified" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Check className="h-3.5 w-3.5" />
          )}
          Verify
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => decide("rejected")}
          disabled={busy !== null}
        >
          {busy === "rejected" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <X className="h-3.5 w-3.5" />
          )}
          Reject
        </Button>
      </div>
      {error ? <p className="text-xs font-medium text-emerald-800">{error}</p> : null}
    </div>
  );
}

/* ── Dataset moderation ────────────────────────────────────────────────── */

export function DatasetModeration({
  datasetId,
  uploaderId,
}: {
  datasetId: string;
  uploaderId: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  if (!isSupabaseConfigured()) return null;

  async function decide(status: "approved" | "rejected") {
    setBusy(status);
    setError(null);
    const failure = await adminUpdate(
      "datasets",
      { status, moderation_note: note || null },
      { id: datasetId },
      `admin.dataset_${status}`,
      datasetId
    );
    if (failure) {
      setError(failure);
      setBusy(null);
      return;
    }
    if (uploaderId) {
      const supabase = createClient();
      await supabase.rpc("send_notification", {
        target: uploaderId,
        title:
          status === "approved"
            ? "Your dataset has been approved"
            : "Dataset review decision",
        body:
          status === "approved"
            ? "Your dataset is now live in the SYNTRIX repository."
            : `Your dataset was not approved. ${note || "See the moderation guidelines."}`,
        link: "/dashboard/datasets",
      });
    }
    router.refresh();
    setBusy(null);
  }

  return (
    <div className="space-y-2">
      <Textarea
        aria-label="Moderation note"
        rows={2}
        placeholder="Optional note (shared with the uploader on rejection)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="text-xs"
      />
      <div className="flex gap-2">
        <Button size="sm" onClick={() => decide("approved")} disabled={busy !== null}>
          {busy === "approved" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Check className="h-3.5 w-3.5" />
          )}
          Approve
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => decide("rejected")}
          disabled={busy !== null}
        >
          {busy === "rejected" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <X className="h-3.5 w-3.5" />
          )}
          Reject
        </Button>
      </div>
      {error ? <p className="text-xs font-medium text-emerald-800">{error}</p> : null}
    </div>
  );
}

/* ── Report resolution ─────────────────────────────────────────────────── */

export function ReportActions({ reportId }: { reportId: string }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const [note, setNote] = React.useState("");

  if (!isSupabaseConfigured()) return null;

  async function resolve(status: "resolved" | "dismissed") {
    setBusy(status);
    const failure = await adminUpdate(
      "reports",
      { status, resolution_note: note || null },
      { id: reportId },
      `admin.report_${status}`,
      reportId
    );
    if (!failure) {
      setOpen(false);
      router.refresh();
    }
    setBusy(null);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Review
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Resolve report</DialogTitle>
          <DialogDescription>
            Record the outcome. The decision is written to the audit log with your
            account as the actor.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="resolution-note">Resolution note (optional)</Label>
          <Textarea
            id="resolution-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What action was taken and why..."
          />
        </div>
        <DialogFooter>
          <Button
            onClick={() => resolve("resolved")}
            disabled={busy !== null}
            className="gap-1.5"
          >
            {busy === "resolved" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            Action taken
          </Button>
          <Button
            variant="outline"
            onClick={() => resolve("dismissed")}
            disabled={busy !== null}
          >
            {busy === "dismissed" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <X className="h-3.5 w-3.5" />
            )}
            Dismiss
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
