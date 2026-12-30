import { PORTAL_LIMITS } from "./schema";

interface RateBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateBucket>();

/**
 * Sliding-window in-memory rate limiter keyed by client IP + organization slug.
 * Note: For multi-region serverless scaling in production, swap the backing store
 * for Upstash Redis / Postgres counter with the same interface.
 */
export function checkPortalRateLimit(
  key: string,
  nowMs: number = Date.now(),
  maxRequests: number = PORTAL_LIMITS.MAX_SUBMISSIONS_PER_WINDOW,
  windowMs: number = PORTAL_LIMITS.RATE_WINDOW_MS
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const cutoff = nowMs - windowMs;
  const existing = buckets.get(key);
  const active = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

  if (active.length >= maxRequests) {
    const oldest = active[0] ?? nowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - nowMs) / 1000)
    );
    buckets.set(key, { timestamps: active });
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  active.push(nowMs);
  buckets.set(key, { timestamps: active });

  // Opportunistic cleanup to bound memory growth
  if (buckets.size > 5_000) {
    for (const [k, v] of buckets.entries()) {
      if (v.timestamps.every((t) => t <= cutoff)) buckets.delete(k);
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - active.length),
    retryAfterSeconds: 0,
  };
}

export function resetPortalRateLimitsForTest() {
  buckets.clear();
}
