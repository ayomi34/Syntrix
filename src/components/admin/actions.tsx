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
  const [done, setDone] = React.useState(false);

  if (!isSupabaseConfigured()) return null;

  const assignable = USER_ROLES.filter(
    (item) => isSuperAdmin || item.key !== "super_admin"
  );

  async function save() {
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError("Your session has expired. Sign in again.");
        return;
      }

      // The role change goes through the database's audited RPC. The database
      // decides whether the caller may make the change, records who made it,
      // and refuses privilege escalation. The browser never writes the role
      // or the audit entry itself.
      const { error: rpcError } = await supabase.rpc("set_user_role", {
        target: profileId,
        new_role: role,
      });

      if (rpcError) {
        setError(rpcError.message);
        return;
      }

      setDone(true);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The role could not be changed."
      );
    } finally {
      setBusy(false);
    }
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
        <span className="sr-only">Save role</span>
      </Button>
      {done ? (
        <span className="text-xs font-medium text-emerald-700">Role updated</span>
      ) : null}
      {error ? (
        <span role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </span>
      ) : null}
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
    try {
      const supabase = createClient();
      // The database applies the decision, records it in the audit log and
      // notifies the member. The browser cannot skip any of those steps.
      const { error: rpcError } = await supabase.rpc("admin_verify_organisation", {
        target: organisationId,
        decision: status,
        verification_note: note || null,
      });
      if (rpcError) throw rpcError;
      setNote("");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The decision could not be recorded."
      );
    } finally {
      setBusy(null);
    }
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
      {error ? (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </p>
      ) : null}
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
    try {
      const supabase = createClient();
      // Moderation, the audit record and the notification are one database
      // operation, so the record of who decided what is always complete.
      const { error: rpcError } = await supabase.rpc("admin_moderate_dataset", {
        target: datasetId,
        decision: status,
        moderation_note: note || null,
      });
      if (rpcError) throw rpcError;
      setNote("");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The decision could not be recorded."
      );
    } finally {
      setBusy(null);
    }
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
      {error ? (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/* ── Report resolution ─────────────────────────────────────────────────── */

export function ReportActions({ reportId }: { reportId: string }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  if (!isSupabaseConfigured()) return null;

  async function resolve(status: "resolved" | "dismissed") {
    setBusy(status);
    setError(null);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("admin_resolve_report", {
        target: reportId,
        decision: status,
        resolution_note: note || null,
      });
      if (rpcError) throw rpcError;
      setOpen(false);
      setNote("");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The decision could not be recorded."
      );
    } finally {
      setBusy(null);
    }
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
        {error ? (
          <p role="alert" className="text-sm font-medium text-rose-700">
            {error}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
