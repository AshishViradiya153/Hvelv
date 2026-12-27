import "server-only";

import { redis } from "@/lib/redis";

export type CounterVerdict =
  { allowed: true } | { allowed: false; retryAfter: number };

function windowKey(scope: string, id: string): string {
  return `Hvelv:view-counter:${scope}:${id}`;
}

const COUNT_WITH_TTL_LUA = `
local hits = redis.call("INCR", KEYS[1])
if hits == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1] * 1000)
end
local ttl = redis.call("PTTL", KEYS[1])
if ttl < 0 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1] * 1000)
  ttl = ARGV[1] * 1000
end
return {hits, ttl}
`;

export async function countWithin(
  scope: string,
  id: string,
  limit: number,
  windowSeconds: number,
  opts?: { failClosed?: boolean | undefined },
): Promise<CounterVerdict> {
  if (!redis) {
    return opts?.failClosed
      ? { allowed: false, retryAfter: 30 }
      : { allowed: true };
  }
  try {
    const [hits, ttlMs] = await redis.eval<[string], number[]>(
      COUNT_WITH_TTL_LUA,
      [windowKey(scope, id)],
      [String(windowSeconds)],
    );
    if (Number(hits) <= limit) return { allowed: true };
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil(Number(ttlMs) / 1000)),
    };
  } catch {
    if (opts?.failClosed) {
      return { allowed: false, retryAfter: 30 };
    }
    // The route-level limit still applies when the counter is unavailable.
    return { allowed: true };
  }
}

export async function clearCounter(scope: string, id: string): Promise<void> {
  if (!redis) return;
  try {
    await redis.del(windowKey(scope, id));
  } catch {
    // The counter expires on its own.
  }
}

const RELEASE_LUA = `
local hits = tonumber(redis.call("GET", KEYS[1]) or "0")
if hits <= 1 then redis.call("DEL", KEYS[1]) return 0 end
return redis.call("DECR", KEYS[1])
`;

/** Undo exactly one increment; never wipes a concurrent request's budget. */
export async function releaseCounter(scope: string, id: string): Promise<void> {
  if (!redis) return;
  try {
    await redis.eval<[], number>(RELEASE_LUA, [windowKey(scope, id)], []);
  } catch {
    // The counter expires on its own.
  }
}
