import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { withApiKey } from "@/lib/api-keys";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/me
 *
 * The key's identity and its usage: requests made, errors, last use and the
 * average response time. This is what a developer polls to monitor their
 * integration.
 */
export const GET = withApiKey(
  async (request, { key }) => {
    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json(
        { ok: false, error: { code: 503, message: "The API is not configured." } },
        { status: 503 }
      );
    }

    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    const { count: today } = await admin
      .from("api_requests")
      .select("id", { count: "exact", head: true })
      .eq("api_key_id", key.id)
      .gte("created_at", startOfDay.toISOString());

    const { count: total } = await admin
      .from("api_requests")
      .select("id", { count: "exact", head: true })
      .eq("api_key_id", key.id);

    const { data: recent } = await admin
      .from("api_requests")
      .select("method, path, status_code, duration_ms, created_at")
      .eq("api_key_id", key.id)
      .order("created_at", { ascending: false })
      .limit(25);

    const { data: profile } = await admin
      .from("profiles")
      .select("username, full_name")
      .eq("id", key.profileId)
      .maybeSingle();

    return NextResponse.json({
      ok: true,
      data: {
        key: { id: key.id, name: key.name, scopes: key.scopes },
        owner: profile
          ? { username: profile.username, full_name: profile.full_name }
          : null,
        usage: {
          requests_today: today ?? 0,
          requests_total: total ?? 0,
          daily_quota: 10_000,
          per_minute_limit: 120,
        },
        recent_requests: (recent ?? []).map((row) => ({
          method: row.method,
          path: row.path,
          status: row.status_code,
          duration_ms: row.duration_ms,
          at: row.created_at,
        })),
      },
    });
  },
  { scope: "datasets:read" }
);
