import "server-only";

import { randomUUID } from "node:crypto";

import type { PlanKey } from "@hvelv/stripe/catalog";

import { createLruCache } from "@/lib/lru";
import { redis } from "@/lib/redis";
import { withTimeout } from "@/lib/utils/async/withTimeout";

const TTL_MS = 5_000;
const VERSION_TTL_SEC = 300;
const MAX_ENTRIES = 1_000;
/** Caps cross-instance invalidation lag while keeping warm hits Redis-free. */
const VERSION_MEMO_TTL_MS = 2_000;

type CachedPlan = { value: PlanKey | "none"; version: string };

const cache = createLruCache<CachedPlan>({ max: MAX_ENTRIES });
const versionMemos = createLruCache<{ version: string | null }>({
  max: MAX_ENTRIES,
});

function versionKey(organizationId: string): string {
  return `plan-cache-version:${organizationId}`;
}

/** Redis must never hold a request open; a timeout reads as "no version". */
async function currentVersion(organizationId: string): Promise<string | null> {
  if (!redis) return null;
  const memo = versionMemos.get(organizationId);
  if (memo) return memo.version;
  try {
    const version = await withTimeout(
      redis.get<string>(versionKey(organizationId)),
      null,
      800,
    );
    versionMemos.set(
      organizationId,
      { version },
      { ttlMs: VERSION_MEMO_TTL_MS },
    );
    return version;
  } catch {
    return null;
  }
}

export async function getCachedPlanKey(
  organizationId: string,
): Promise<PlanKey | null | undefined> {
  const cached = cache.get(organizationId);
  if (!cached) return undefined;
  const version = await currentVersion(organizationId);
  if (version && version !== cached.version) {
    cache.delete(organizationId);
    return undefined;
  }
  return cached.value === "none" ? null : cached.value;
}

export async function peekPlanCacheVersion(
  organizationId: string,
): Promise<string | null> {
  return currentVersion(organizationId);
}

export async function setCachedPlanKey(
  organizationId: string,
  planKey: PlanKey | null,
  versionHint?: string | null | undefined,
): Promise<void> {
  // Stamp with the pre-load version: a mid-load invalidation then misses
  // instead of serving the stale value as current.
  const version =
    versionHint !== undefined
      ? (versionHint ?? `boot:${randomUUID()}`)
      : ((await currentVersion(organizationId)) ?? `boot:${randomUUID()}`);
  cache.set(
    organizationId,
    { value: planKey ?? "none", version },
    { ttlMs: TTL_MS },
  );
}

export async function invalidateOrgPlanKey(
  organizationId: string,
): Promise<void> {
  cache.delete(organizationId);
  // Drop the memo too, or this instance keeps re-reading the pre-bump version.
  versionMemos.delete(organizationId);
  if (!redis) return;
  try {
    await redis.set(
      versionKey(organizationId),
      `${Date.now()}:${randomUUID()}`,
      {
        ex: VERSION_TTL_SEC,
      },
    );
  } catch {
    // Local entry is already gone; a shared-invalidation failure is retryable.
  }
}
