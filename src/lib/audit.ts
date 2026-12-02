import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Append-only audit trail for sensitive actions.
 * Writes are best-effort: a failing audit insert must never break the
 * primary action, but everything important is logged when possible.
 */
export async function logAudit(
  supabase: SupabaseClient,
  actorId: string | null,
  action: string,
  entityType?: string,
  entityId?: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  try {
    await supabase.from("audit_logs").insert({
      actor_id: actorId,
      action,
      entity_type: entityType ?? null,
      entity_id: entityId ?? null,
      metadata: metadata ?? null,
    });
  } catch {
    // Intentionally swallowed — see doc comment.
  }
}
