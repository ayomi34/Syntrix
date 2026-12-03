"use client";

import * as React from "react";
import { Flag, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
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

/**
 * Report content for moderator review. Inserts a row in the reports table;
 * moderators resolve reports in the admin area.
 */
export function ReportButton({
  entityType,
  entityId,
  label = "Report",
}: {
  entityType: "dataset" | "project" | "post" | "comment" | "competition" | "profile" | "organisation";
  entityId: string;
  label?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<"idle" | "done" | "error">("idle");

  async function submit() {
    if (reason.trim().length < 10) return;
    setLoading(true);
    setResult("idle");
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setResult("error");
        return;
      }
      const { error } = await supabase.from("reports").insert({
        reporter_id: user.id,
        entity_type: entityType,
        entity_id: entityId,
        reason: reason.trim(),
      });
      setResult(error ? "error" : "done");
      if (!error) {
        setReason("");
        setTimeout(() => {
          setOpen(false);
          setResult("idle");
        }, 1500);
      }
    } catch {
      setResult("error");
    } finally {
      setLoading(false);
    }
  }

  if (!isSupabaseConfigured()) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-slate-500">
          <Flag className="h-3.5 w-3.5" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report this content</DialogTitle>
          <DialogDescription>
            Moderators review reports for copyright, licensing, privacy and quality
            issues. Describe the problem in detail. Abusive reports may lead to
            account restrictions.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="report-reason">What is the issue?</Label>
          <Textarea
            id="report-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. This dataset includes personal information that should not be published..."
            rows={4}
          />
          <p className="text-xs text-slate-400">Minimum 10 characters.</p>
        </div>
        {result === "done" ? (
          <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Report submitted. Thank you for helping keep SYNTRIX trustworthy.
          </p>
        ) : null}
        {result === "error" ? (
          <p className="rounded-md border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            Could not submit the report. Make sure you are signed in and try again.
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={loading || reason.trim().length < 10}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Submit report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
