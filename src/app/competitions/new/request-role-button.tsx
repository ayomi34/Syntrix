"use client";

import * as React from "react";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

/**
 * Requests the Competition Organiser role. The request is written to the
 * audit log (visible to administrators in the admin console) and a
 * confirmation notification is sent to the requester.
 */
export function RequestRoleButton() {
  const [loading, setLoading] = React.useState(false);
  const [requested, setRequested] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (!isSupabaseConfigured()) return null;

  async function request() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError("Sign in first.");
        return;
      }
      const { error: auditError } = await supabase.from("audit_logs").insert({
        actor_id: user.id,
        action: "role_request.competition_organiser",
        entity_type: "profile",
        entity_id: user.id,
        metadata: { requested_role: "competition_organiser", via: "/competitions/new" },
      });
      if (auditError) {
        setError(`Could not record the request: ${auditError.message}`);
        return;
      }
      await supabase.rpc("send_notification", {
        target: user.id,
        title: "Role request submitted",
        body: "Your request for Competition Organiser permissions is queued for administrator review.",
        link: "/competitions/new",
      });
      setRequested(true);
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  if (requested) {
    return (
      <Button disabled className="gap-2">
        <CheckCircle2 className="h-4 w-4" />
        Request submitted for review
      </Button>
    );
  }

  return (
    <div>
      <Button onClick={request} disabled={loading}>
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <ShieldCheck className="h-4 w-4" />
        )}
        Request organiser role
      </Button>
      {error ? <p className="mt-2 text-xs font-medium text-emerald-800">{error}</p> : null}
    </div>
  );
}
