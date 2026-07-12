// football-data.org sends its current rate-limit status on every response
// via two headers:
//   X-Requests-Available-Minute — how many calls are left in this minute
//   X-RequestCounter-Reset      — seconds until that counter resets
// Reading these lets us back off proactively instead of firing requests
// and hoping we don't hit a 429. Shared across every function in
// footballData.ts since they all draw from the same per-key limit.

let requestsAvailable: number | null = null;
let resetAt: number | null = null; // epoch ms when the current minute's counter resets

/** Call this with every response's headers, successful or not. */
export function recordRateLimitHeaders(headers: Headers) {
  const available = headers.get("X-Requests-Available-Minute");
  const resetSeconds = headers.get("X-RequestCounter-Reset");
  if (available !== null) requestsAvailable = Number(available);
  if (resetSeconds !== null) resetAt = Date.now() + Number(resetSeconds) * 1000;
}

/** True if we should skip a call right now, based on the last known headers. */
export function isThrottled(): boolean {
  if (requestsAvailable === null) return false; // no data yet — let the first request through
  if (requestsAvailable > 0) return false;
  if (resetAt !== null && Date.now() >= resetAt) return false; // window should have reset by now
  return true;
}
