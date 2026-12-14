// Simple in-memory per-key sliding-window rate limit (single-instance server).
// Returns true when the request is allowed, false when the limit is exceeded.
// For a multi-instance deployment this would move to a shared store (Redis/DB).
const buckets = new Map(); // key -> number[] of request timestamps

export function rateLimit(key, { max = 5, windowMs = 60 * 60 * 1000 } = {}) {
  const now = Date.now();
  const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    buckets.set(key, recent);
    return false; // blocked
  }
  recent.push(now);
  buckets.set(key, recent);
  return true; // allowed
}
