import { describe, expect, it } from "vitest";
import { RateLimiter } from "./rate-limit";

describe("RateLimiter", () => {
  it("allows up to the limit inside a window", () => {
    let now = 1_000;
    const limiter = new RateLimiter(() => now);

    expect(limiter.consume("u", { limit: 2, windowMs: 1_000 }).allowed).toBe(true);
    expect(limiter.consume("u", { limit: 2, windowMs: 1_000 }).allowed).toBe(true);

    const blocked = limiter.consume("u", { limit: 2, windowMs: 1_000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("frees capacity after the window slides", () => {
    let now = 0;
    const limiter = new RateLimiter(() => now);
    limiter.consume("u", { limit: 1, windowMs: 1_000 });
    expect(limiter.consume("u", { limit: 1, windowMs: 1_000 }).allowed).toBe(false);

    now += 1_001;
    expect(limiter.consume("u", { limit: 1, windowMs: 1_000 }).allowed).toBe(true);
  });

  it("tracks keys independently", () => {
    const limiter = new RateLimiter();
    expect(limiter.consume("a", { limit: 1, windowMs: 1_000 }).allowed).toBe(true);
    expect(limiter.consume("a", { limit: 1, windowMs: 1_000 }).allowed).toBe(false);
    expect(limiter.consume("b", { limit: 1, windowMs: 1_000 }).allowed).toBe(true);
  });

  it("reset clears all buckets", () => {
    const limiter = new RateLimiter();
    limiter.consume("a", { limit: 1, windowMs: 1_000 });
    limiter.reset();
    expect(limiter.consume("a", { limit: 1, windowMs: 1_000 }).allowed).toBe(true);
  });
});
