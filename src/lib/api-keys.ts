import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";

/**
 * SYNTRIX developer API — key handling.
 *
 * A key is shown to its owner exactly once, at creation. The database keeps
 * only the SHA-256 hash and the first few characters, so a leaked database
 * cannot be turned back into a usable credential.
 *
 * Every request is authenticated here, rate limited per key, counted against
 * a daily quota that is stored with the key, and written to the request
 * history so the owner can see what their key has been doing.
 */

export const API_KEY_PREFIX = "sk_live_";
export const API_SCOPES = ["datasets:read", "datasets:download"] as const;
export type ApiScope = (typeof API_SCOPES)[number];

/** Requests allowed per minute, per key. */
const PER_MINUTE_LIMIT = 120;

/** Requests allowed per day, per key. */
const DAILY_QUOTA = 10_000;

export type ApiKeyIdentity = {
  id: string;
  profileId: string;
  name: string;
  scopes: string[];
};

export type ApiAuthFailure = {
  ok: false;
  status: number;
  message: string;
  headers?: Record<string, string>;
};

/** Create a new key. The plaintext is returned once and never stored. */
export function generateApiKey(): {
  plaintext: string;
  prefix: string;
  hash: string;
} {
  const secret = randomBytes(24).toString("base64url");
  const plaintext = `${API_KEY_PREFIX}${secret}`;
  return {
    plaintext,
    prefix: plaintext.slice(0, API_KEY_PREFIX.length + 6),
    hash: hashApiKey(plaintext),
  };
}

/** SHA-256 of the whole key, hex encoded. */
export function hashApiKey(plaintext: string): string {
  return createHash("sha256").update(plaintext).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * Authenticate a request that carries `Authorization: Bearer <key>`.
 *
 * Returns the key's identity, or a failure with the status code the route
 * should answer with.
 */
export async function authenticateApiKey(
  request: Request
): Promise<{ ok: true; key: ApiKeyIdentity } | ApiAuthFailure> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    return {
      ok: false,
      status: 401,
      message:
        "Missing API key. Send it as 'Authorization: Bearer sk_live_...'.",
      headers: { "WWW-Authenticate": "Bearer" },
    };
  }

  const plaintext = match[1].trim();
  if (!plaintext.startsWith(API_KEY_PREFIX)) {
    return { ok: false, status: 401, message: "That is not a SYNTRIX API key." };
  }

  const admin = createAdminClient();
  if (!admin) {
    return {
      ok: false,
      status: 503,
      message:
        "The API is not configured on this deployment. SUPABASE_SERVICE_ROLE_KEY is required to serve API requests.",
    };
  }

  const { data: key, error } = await admin
    .from("api_keys")
    .select("id, profile_id, name, scopes, key_hash, revoked_at, expires_at")
    .eq("key_hash", hashApiKey(plaintext))
    .maybeSingle();

  if (error) {
    return { ok: false, status: 500, message: "The key could not be verified." };
  }
  if (!key) {
    return { ok: false, status: 401, message: "That API key is not recognised." };
  }
  if (!safeEqual(key.key_hash, hashApiKey(plaintext))) {
    return { ok: false, status: 401, message: "That API key is not recognised." };
  }
  if (key.revoked_at) {
    return {
      ok: false,
      status: 401,
      message: "That API key has been revoked. Create a new key in your account settings.",
    };
  }
  if (key.expires_at && new Date(key.expires_at) < new Date()) {
    return { ok: false, status: 401, message: "That API key has expired." };
  }

  return {
    ok: true,
    key: {
      id: key.id,
      profileId: key.profile_id,
      name: key.name,
      scopes: key.scopes ?? [],
    },
  };
}

/**
 * Rate limit and daily quota for an authenticated key.
 * Returns null when the request may proceed.
 */
export async function enforceApiQuota(
  key: ApiKeyIdentity
): Promise<ApiAuthFailure | null> {
  const burst = checkRateLimit(`apikey:${key.id}`, PER_MINUTE_LIMIT, 60_000);
  if (!burst.allowed) {
    return {
      ok: false,
      status: 429,
      message: `Rate limit reached: ${PER_MINUTE_LIMIT} requests per minute.`,
      headers: { "Retry-After": String(burst.retryAfterSeconds) },
    };
  }

  const admin = createAdminClient();
  if (admin) {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const { count } = await admin
      .from("api_requests")
      .select("id", { count: "exact", head: true })
      .eq("api_key_id", key.id)
      .gte("created_at", startOfDay.toISOString());
    if ((count ?? 0) >= DAILY_QUOTA) {
      return {
        ok: false,
        status: 429,
        message: `Daily quota reached: ${DAILY_QUOTA} requests per key per day.`,
      };
    }
  }

  return null;
}

/** Record the request in the key owner's history. Best effort. */
export async function recordApiRequest(
  key: ApiKeyIdentity | null,
  request: Request,
  statusCode: number,
  durationMs: number
): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  try {
    const url = new URL(request.url);
    await admin.from("api_requests").insert({
      api_key_id: key?.id ?? null,
      profile_id: key?.profileId ?? null,
      method: request.method,
      path: url.pathname + url.search,
      status_code: statusCode,
      duration_ms: durationMs,
    });
    if (key) {
      await admin
        .from("api_keys")
        .update({ last_used_at: new Date().toISOString() })
        .eq("id", key.id);
    }
  } catch {
    // The history must never break a request.
  }
}

export type ApiHandler = (
  request: Request,
  context: { key: ApiKeyIdentity; params: Record<string, string> }
) => Promise<NextResponse>;

/**
 * Wrap a route handler with the whole developer-API contract:
 * authentication, rate limiting, quota, request logging and a consistent
 * error shape.
 */
export function withApiKey(
  handler: ApiHandler,
  options: { scope?: ApiScope } = {}
): (request: Request, context: { params: Record<string, string> }) => Promise<NextResponse> {
  return async (request, context) => {
    const startedAt = Date.now();
    const auth = await authenticateApiKey(request);

    if (!auth.ok) {
      await recordApiRequest(null, request, auth.status, Date.now() - startedAt);
      return NextResponse.json(
        { ok: false, error: { code: auth.status, message: auth.message } },
        { status: auth.status, headers: auth.headers }
      );
    }

    if (options.scope && !auth.key.scopes.includes(options.scope)) {
      await recordApiRequest(auth.key, request, 403, Date.now() - startedAt);
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 403,
            message: `This key does not have the '${options.scope}' scope.`,
          },
        },
        { status: 403 }
      );
    }

    const quota = await enforceApiQuota(auth.key);
    if (quota) {
      await recordApiRequest(auth.key, request, quota.status, Date.now() - startedAt);
      return NextResponse.json(
        { ok: false, error: { code: quota.status, message: quota.message } },
        { status: quota.status, headers: quota.headers }
      );
    }

    try {
      const response = await handler(request, { key: auth.key, params: context.params });
      await recordApiRequest(auth.key, request, response.status, Date.now() - startedAt);
      response.headers.set("X-RateLimit-Limit", String(PER_MINUTE_LIMIT));
      return response;
    } catch (cause) {
      await recordApiRequest(auth.key, request, 500, Date.now() - startedAt);
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 500,
            message:
              cause instanceof Error ? cause.message : "The request could not be completed.",
          },
        },
        { status: 500 }
      );
    }
  };
}
