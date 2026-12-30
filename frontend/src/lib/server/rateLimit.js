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

// Failure-based throttling for login: count only FAILED attempts within the
// window, and clear them on a successful login. This never locks out someone
// who is logging in correctly.
export function failureCount(key, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  buckets.set(key, recent);
  return recent.length;
}

export function recordFailure(key) {
  const arr = buckets.get(key) || [];
  arr.push(Date.now());
  buckets.set(key, arr);
}

export function clearFailures(key) {
  buckets.delete(key);
}
