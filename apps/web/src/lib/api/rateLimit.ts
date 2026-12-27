import { env } from "@/lib/env";

import "server-only";

import { createHash } from "node:crypto";

import { ApiError } from "@/lib/api/errors";
import { redis, type RedisStore } from "@/lib/redis";
import { toError } from "@/lib/utils/async/toError";
import { ipFamilyOf, ipRangeOf } from "@/lib/utils/ipCidr";

const UNKNOWN_IP = "ip:unknown";
const UNKNOWN_IP_LIMIT_MULTIPLIER = 20;

const IPV4_MAPPED_PREFIX = 0xffffn << 32n;
const LOW_32 = (1n << 32n) - 1n;

export function rateLimitSubject(ip: string | null): string {
  const address = ip?.trim() ?? "";
  if (!address) return UNKNOWN_IP;
  if (ipFamilyOf(address) !== 6) return address;
  const exact = ipRangeOf(address);
  if (exact && exact.start >> 32n === IPV4_MAPPED_PREFIX >> 32n) {
    const v4 = exact.start & LOW_32;
    return [24n, 16n, 8n, 0n].map((shift) => (v4 >> shift) & 0xffn).join(".");
  }
  const subnet = ipRangeOf(`${address}/64`);
  return subnet ? `${subnet.start.toString(16)}/64` : address;
}

/** A slow store admits the request (fail open) — a stall would hit every request. */
const LIMITER_TIMEOUT_MS = 2000;

/** Undetermined IPs share one bucket with a wider budget (can't be attributed). */
export function limitForIp(args: {
  ip: string | null;
  limit: number;
  unknownLimit?: number | undefined;
}): number {
  if (args.ip?.trim()) return args.limit;
  return args.unknownLimit ?? args.limit * UNKNOWN_IP_LIMIT_MULTIPLIER;
}

/** Sliding window; ARGV[4] = "0" peeks. A refusal returns the exact retry instant. */
const SLIDING_WINDOW_LUA = `
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local spend = ARGV[4] ~= "0"
local curr = tonumber(redis.call("GET", KEYS[1]) or "0")
local prev = tonumber(redis.call("GET", KEYS[2]) or "0")
local elapsed = now % window
local estimated = prev * (1 - elapsed / window) + curr
local resetAt = now - elapsed + window
if estimated >= limit then
  local retryAt
  if curr < limit and prev > 0 then
    -- prev's weight decays within this window
    retryAt = now + window * (1 - (limit - curr) / prev) - elapsed
  elseif curr > 0 then
    -- curr decays as next window's prev
    retryAt = resetAt + window * (1 - limit / curr)
  else
    retryAt = resetAt + window
  end
  local remaining = limit - math.floor(estimated)
  if remaining < 0 then remaining = 0 end
  -- Lua replies truncate numbers, so round up
  return {0, limit, remaining, math.ceil(retryAt) + 1}
end
if not spend then
  return {1, limit, limit - math.floor(estimated), resetAt}
end
redis.call("INCR", KEYS[1])
redis.call("PEXPIRE", KEYS[1], window * 2)
local remaining = limit - math.floor(estimated) - 1
if remaining < 0 then remaining = 0 end
return {1, limit, remaining, resetAt}
`;

interface LimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
  retryAt: number;
}

/** Stable, bounded key segment so identifiers can never collide or bloat keys. */
function identifierSegment(identifier: string): string {
  return createHash("sha256").update(identifier).digest("hex").slice(0, 32);
}

function windowKeys(
  namespace: string,
  bucket: string,
  limit: number,
  windowSeconds: number,
  identifier: string,
  now: number,
): { keys: string[]; windowMs: number } {
  const windowMs = Math.max(1, Math.floor(windowSeconds * 1000));
  const index = Math.floor(now / windowMs);
  const hashTag = `${namespace}:${bucket}:${limit}:${windowSeconds}`;
  const segment = identifierSegment(identifier);
  return {
    windowMs,
    keys: [
      `rl:{${hashTag}}:${segment}:${index}`,
      `rl:{${hashTag}}:${segment}:${index - 1}`,
    ],
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("rate-limit store timed out")),
      ms,
    );
    timer.unref();
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(toError(error));
      },
    );
  });
}

async function consume(
  client: RedisStore,
  args: {
    namespace: string;
    bucket: string;
    identifier: string;
    limit: number;
    windowSeconds: number;
    peek?: boolean | undefined;
  },
): Promise<LimitResult> {
  const now = Date.now();
  const { keys, windowMs } = windowKeys(
    args.namespace,
    args.bucket,
    args.limit,
    args.windowSeconds,
    args.identifier,
    now,
  );
  const raw = await withTimeout(
    client.eval<[string, string, string, string], number[]>(
      SLIDING_WINDOW_LUA,
      keys,
      [
        String(now),
        String(windowMs),
        String(args.limit),
        args.peek ? "0" : "1",
      ],
    ),
    LIMITER_TIMEOUT_MS,
  );
  return {
    success: Number(raw[0]) === 1,
    limit: Number(raw[1]),
    remaining: Number(raw[2]),
    reset: Number(raw[3]),
    retryAt: Number(raw[3]),
  };
}

function rateLimitHeaders(result: LimitResult): Record<string, string> {
  const resetEpochSec = Math.ceil(result.reset / 1000);
  return {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(Math.max(0, result.remaining)),
    "X-RateLimit-Reset": String(resetEpochSec),
  };
}

const blockedCache = new Map<
  string,
  { retryAt: number; reset: number; limit: number; bucket: string }
>();
const BLOCKED_CACHE_MAX = 10_000;

function blockedKey(opts: {
  namespace: string;
  identifier: string;
  bucket: string;
  limit: number;
  windowSeconds: number;
}): string {
  return `${opts.namespace}:${opts.bucket}:${opts.limit}:${opts.windowSeconds}:${identifierSegment(opts.identifier)}`;
}

export async function enforceRateLimit(opts: {
  /** "public" (IP-billed), "apikey" (key-billed) or "internal" (globally billed). */
  namespace: "public" | "apikey" | "internal";
  /** Budget owner: IP (optionally suffixed) or API key id. */
  identifier: string;
  bucket: string;
  limit: number;
  windowSeconds: number;
  /** Fail closed (503) instead of open on a Redis outage — for credential-guessing budgets. */
  failClosed?: boolean | undefined;
  /** Refuse when already over budget, without consuming any. */
  peek?: boolean | undefined;
}): Promise<Record<string, string>> {
  const key = blockedKey(opts);
  const cached = blockedCache.get(key);
  if (cached) {
    if (Date.now() < cached.retryAt) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((cached.retryAt - Date.now()) / 1000),
      );
      throw new ApiError({
        code: "rate_limit_exceeded",
        message: "Too many requests. Please try again later.",
        headers: {
          ...rateLimitHeaders({
            success: false,
            limit: cached.limit,
            remaining: 0,
            reset: cached.reset,
            retryAt: cached.retryAt,
          }),
          "Retry-After": String(retryAfterSec),
        },
      });
    }
    blockedCache.delete(key);
  }
  if (!redis) {
    // Emergency hatch (.env.example) opens availability buckets only;
    // credential budgets (failClosed) never open outside development.
    const failOpen =
      process.env.NODE_ENV === "development" ||
      (env.RATE_LIMIT_ALLOW_FAIL_OPEN === true && !opts.failClosed);
    if (!failOpen) {
      // Missing limiter is a deploy fault: 503 + backoff, not the client's budget.
      throw new ApiError({
        code: "service_unavailable",
        message: "Service temporarily unavailable. Please try again later.",
        headers: { "Retry-After": "30" },
      });
    }
    return {};
  }

  let result: LimitResult;
  try {
    result = await consume(redis, opts);
  } catch (error) {
    // Credential-guessing budgets fail closed; availability budgets fail open.
    // Always log: a silent production fail-open hides limiter outages.
    console.error(
      `[rate-limit] ${opts.bucket} failed (failClosed=${Boolean(opts.failClosed)})`,
      error,
    );
    if (opts.failClosed && process.env.NODE_ENV !== "development") {
      throw new ApiError({
        code: "service_unavailable",
        message: "Service temporarily unavailable. Please try again later.",
        headers: { "Retry-After": "30" },
      });
    }
    return {};
  }

  const headers = rateLimitHeaders(result);
  if (!result.success) {
    if (blockedCache.size > BLOCKED_CACHE_MAX) {
      const oldest: string | undefined = blockedCache.keys().next().value;
      if (oldest) blockedCache.delete(oldest);
    }
    blockedCache.set(key, {
      retryAt: result.retryAt,
      reset: result.reset,
      limit: result.limit,
      bucket: opts.bucket,
    });
    // Retry-After belongs on the refusal only (RFC 9110 §10.2.3).
    const retryAfterSec = Math.max(
      1,
      Math.ceil((result.retryAt - Date.now()) / 1000),
    );
    throw new ApiError({
      code: "rate_limit_exceeded",
      message: "Too many requests. Please try again later.",
      headers: { ...headers, "Retry-After": String(retryAfterSec) },
    });
  }
  return headers;
}
