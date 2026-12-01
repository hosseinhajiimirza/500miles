/**
 * In-process rate limiting.
 *
 * This is deliberately dependency-free and good enough for a single Node
 * instance. If the app is scaled horizontally, replace `RateLimiter` with a
 * shared store (Redis / Upstash) — the interface is already isolated.
 */

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAt: number;
  retryAfterSeconds: number;
};

type Options = {
  limit: number;
  windowMs: number;
};

export class RateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  consume(key: string, { limit, windowMs }: Options): RateLimitResult {
    const current = this.now();
    const windowStart = current - windowMs;

    const hits = (this.buckets.get(key) ?? []).filter((time) => time > windowStart);
    const allowed = hits.length < limit;
    if (allowed) hits.push(current);
    this.buckets.set(key, hits);

    // Opportunistic cleanup so the map cannot grow forever.
    if (this.buckets.size > 5_000) {
      for (const [bucketKey, times] of this.buckets) {
        if (times.every((time) => time <= windowStart)) this.buckets.delete(bucketKey);
      }
    }

    const oldest = hits[0] ?? current;
    const resetAt = oldest + windowMs;
    return {
      allowed,
      remaining: Math.max(0, limit - hits.length),
      limit,
      resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAt - current) / 1000)),
    };
  }

  reset(): void {
    this.buckets.clear();
  }
}

const globalKey = "__milesChatRateLimiter" as const;
type GlobalWithLimiter = typeof globalThis & { [globalKey]?: RateLimiter };

/** Shared limiter that survives dev hot reloads. */
export function getRateLimiter(): RateLimiter {
  const scope = globalThis as GlobalWithLimiter;
  scope[globalKey] ??= new RateLimiter();
  return scope[globalKey];
}
