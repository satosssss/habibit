/**
 * Best-effort, in-memory sliding-window limiter. It exists to stop a stuck
 * retry loop or a casual abuser from burning a free-tier API quota. It is not a
 * security boundary: state is per server instance and resets on restart.
 *
 * One call can check several keys at once (for example the caller and
 * "everyone"). The attempt is all-or-nothing: if any key is full, nothing is
 * recorded on any key, so a refused request never spends quota.
 */
export interface RateCheck {
  key: string;
  limit: number;
}

export interface RateLimiter {
  /** Returns true and records the attempt on every key, or false and records nothing. */
  tryConsume(checks: RateCheck[], now: number): boolean;
  size(): number;
}

interface Options {
  /** Sweep expired keys once the map holds this many. */
  sweepAt?: number;
  /** Hard ceiling. Beyond it the oldest keys are evicted, live or not. */
  maxKeys?: number;
}

export function createRateLimiter(windowMs: number, options: Options = {}): RateLimiter {
  const sweepAt = options.sweepAt ?? 1_000;
  const maxKeys = options.maxKeys ?? 5_000;
  const hits = new Map<string, number[]>();

  const recent = (key: string, now: number): number[] =>
    (hits.get(key) ?? []).filter((at) => now - at < windowMs);

  function sweep(now: number): void {
    if (hits.size < sweepAt) return;
    for (const [key, times] of hits) {
      if (!times.some((at) => now - at < windowMs)) hits.delete(key);
    }
  }

  /** Map iterates in insertion order, so this drops the oldest keys first. */
  function enforceCap(): void {
    for (const key of hits.keys()) {
      if (hits.size <= maxKeys) break;
      hits.delete(key);
    }
  }

  return {
    tryConsume(checks, now) {
      sweep(now);
      const windows = checks.map((check) => ({ ...check, times: recent(check.key, now) }));
      if (windows.some((w) => w.times.length >= w.limit)) return false;
      for (const w of windows) {
        w.times.push(now);
        // Re-insert so a busy key moves to the back of the eviction order.
        hits.delete(w.key);
        hits.set(w.key, w.times);
      }
      enforceCap();
      return true;
    },
    size: () => hits.size,
  };
}
