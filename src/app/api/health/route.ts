import { NextResponse } from "next/server";
import { isSupabaseConfigured, createAdminClient } from "@/lib/supabase/server";
import { isAiConfigured } from "@/lib/ai/openrouter";
import { paymentsEnabled } from "@/lib/payments/providers";

/**
 * GET /api/health — platform dependency status.
 * Reports honestly which external services are configured. No secrets leak:
 * only booleans and public metadata are returned.
 */
export async function GET() {
  const services = {
    supabase: {
      configured: isSupabaseConfigured(),
      serviceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
      note: isSupabaseConfigured()
        ? "Database, authentication and storage are connected."
        : "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    },
    aiAssistant: {
      configured: isAiConfigured(),
      note: isAiConfigured()
        ? "OpenRouter integration active."
        : "Set OPENROUTER_API_KEY to enable the AI assistant.",
    },
    payments: {
      activated: paymentsEnabled(),
      note: paymentsEnabled()
        ? "Payment provider configured."
        : "Payments intentionally disabled until provider accounts are verified and tested.",
    },
    pythonExecution: {
      configured: Boolean(process.env.PYTHON_EXECUTION_URL),
      note: process.env.PYTHON_EXECUTION_URL
        ? "External Python evaluation service configured."
        : "Deploy python/evaluation-service separately and set PYTHON_EXECUTION_URL for sandboxed code execution.",
    },
  };

  // Optional liveness probe against the database when a service key exists.
  let databaseReachable: boolean | null = null;
  const admin = createAdminClient();
  if (admin) {
    const { error } = await admin.from("profiles").select("id", { count: "exact", head: true }).limit(1);
    databaseReachable = !error;
  }

  return NextResponse.json({
    status: "ok",
    platform: "SYNTRIX",
    tagline: "Where Data Meets Discovery.",
    time: new Date().toISOString(),
    timezone: "Africa/Lagos",
    databaseReachable,
    services,
  });
}
