import "server-only";

/**
 * Fixed-window rate limits kept in process memory.
 *
 * Best effort: a restart clears them, and on serverless hosts each instance has its
 * own memory. They slow down abuse; they don't guarantee anything. Put a CDN/WAF
 * limit in front for real protection. Duplicate forms are stopped by the unique
 * `submission_id` column in PostgreSQL, not here.
 *
 * Each limiter is kept on `globalThis` under its name, so `next dev` reloads and
 * separate route bundles share one count instead of starting from zero.
 */

export type RateLimitResult = { allowed: boolean; retryAfterSec: number };

export type RateLimiter = {
  /** Counts one hit for `key` (an IP, an email…) and says whether it is still allowed. */
  take(key: string, now?: number): RateLimitResult;
  /** Says whether `key` is currently blocked, without counting a hit. */
  peek(key: string, now?: number): RateLimitResult;
  /** Forgets `key`, e.g. after a successful login. */
  reset(key: string): void;
};

/** Stop tracking new keys past this many, so a flood of IPs can't fill memory. */
const MAX_TRACKED = 5_000;

type Entry = { count: number; resetAt: number };
const store = globalThis as typeof globalThis & { __kajaawaRateLimits?: Map<string, Map<string, Entry>> };

export function createRateLimiter(name: string, { windowMs, max }: { windowMs: number; max: number }): RateLimiter {
  store.__kajaawaRateLimits ??= new Map();
  let hits = store.__kajaawaRateLimits.get(name);
  if (!hits) {
    hits = new Map();
    store.__kajaawaRateLimits.set(name, hits);
  }
  const map = hits;

  const current = (key: string, now: number) => {
    const entry = map.get(key);
    return entry && entry.resetAt > now ? entry : undefined;
  };
  const result = (entry: Entry | undefined, now: number): RateLimitResult =>
    !entry || entry.count <= max
      ? { allowed: true, retryAfterSec: 0 }
      : { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };

  return {
    take(key, now = Date.now()) {
      let entry = current(key, now);
      if (!entry) {
        if (map.size >= MAX_TRACKED) map.clear();
        entry = { count: 0, resetAt: now + windowMs };
        map.set(key, entry);
      }
      entry.count += 1;
      return result(entry, now);
    },
    peek(key, now = Date.now()) {
      const entry = current(key, now);
      // Blocked only once the limit has been passed, same as take().
      return entry && entry.count >= max ? { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) } : { allowed: true, retryAfterSec: 0 };
    },
    reset(key) {
      map.delete(key);
    },
  };
}

/** The public enquiry and cab enquiry forms, together: 5 per IP every 10 minutes. */
export const formSubmissionLimit = createRateLimiter("form-submissions", { windowMs: 10 * 60_000, max: 5 });

/**
 * Time trap for the same forms: no real person fills one in under 2.5 s. The form
 * sends how long it was open (`elapsedMs`); faster than this is treated like the honeypot.
 */
export const MIN_FILL_MS = 2_500;
