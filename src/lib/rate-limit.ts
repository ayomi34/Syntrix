/**
 * Sliding-window rate limiter for API routes.
 *
 * In-memory per instance — appropriate for a single deployment. For
 * multi-instance production, back this with Redis or Supabase; the interface
 * (checkRateLimit) is the only contract route handlers depend on.
 */

type Bucket = number[]; // timestamps (ms) of recent requests

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();

  // Opportunistic cleanup to bound memory usage.
  if (buckets.size > MAX_BUCKETS) {
    for (const [k, v] of Array.from(buckets.entries())) {
      if (v.length === 0 || v[v.length - 1] < now - windowMs) buckets.delete(k);
      if (buckets.size <= MAX_BUCKETS / 2) break;
    }
  }

  const bucket = (buckets.get(key) ?? []).filter((t) => t > now - windowMs);

  if (bucket.length >= limit) {
    buckets.set(key, bucket);
    const retryAfterSeconds = Math.ceil((bucket[0] + windowMs - now) / 1000);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.push(now);
  buckets.set(key, bucket);
  return {
    allowed: true,
    remaining: limit - bucket.length,
    retryAfterSeconds: 0,
  };
}

/** Convenience: client identifier from request headers. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}
