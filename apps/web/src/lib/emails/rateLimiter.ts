import { sleep } from "@hvelv/shared/lib/abort";

/** Minimal in-process token bucket. Resend retries remain the cross-instance backstop. */
export interface RateLimiter {
  acquire(waitBudgetMs: number): Promise<boolean>;
}

export function createTokenBucket(
  capacity: number,
  refillPerSecond: number,
  now: () => number = Date.now,
  wait: (ms: number) => Promise<void> = sleep,
): RateLimiter {
  let tokens = capacity;
  let lastRefill = now();

  function refill(current: number): void {
    const elapsed = Math.max(0, current - lastRefill);
    tokens = Math.min(capacity, tokens + (elapsed / 1_000) * refillPerSecond);
    lastRefill = current;
  }

  return {
    async acquire(waitBudgetMs: number): Promise<boolean> {
      const deadline = now() + waitBudgetMs;
      // A frozen clock (e.g. fake timers that stub wait) must not spin forever.
      let waits = 0;
      while (waits < 100) {
        refill(now());
        if (tokens >= 1) {
          tokens -= 1;
          return true;
        }
        const delayMs = Math.ceil(((1 - tokens) / refillPerSecond) * 1_000);
        if (now() + delayMs > deadline) return false;
        waits += 1;
        await wait(delayMs);
      }
      return false;
    },
  };
}
