import { HttpError } from "./http";

const globalForLimits = globalThis as unknown as { __gosipRateLimits?: Map<string, number[]> };
const buckets = (globalForLimits.__gosipRateLimits ??= new Map<string, number[]>());

/** Sliding-window limiter, in memory. Good enough for a single-node deployment. */
export function enforceRateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((time) => now - time < windowMs);
  if (hits.length >= max) {
    throw new HttpError(429, "You're going a bit fast. Try again in a moment.");
  }
  hits.push(now);
  buckets.set(key, hits);

  if (buckets.size > 5_000) {
    for (const [bucketKey, times] of buckets) {
      if (times.every((time) => now - time >= windowMs)) buckets.delete(bucketKey);
    }
  }
}
