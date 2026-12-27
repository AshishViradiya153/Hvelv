import "server-only";

import { LRUCache } from "lru-cache";

import { afterCommit, type MemberRole } from "@hvelv/db";
import type { ApiKey, Organization } from "@hvelv/db/schema";

import { redis } from "@/lib/redis";
import { incrWithExpire } from "@/lib/redisScripts";

/** 5s secret-hash memo; Redis epoch checks make revocation land across instances. */
export type BearerActorMemoEntry = {
  keyId: string;
  epoch: number;
  row: typeof ApiKey.$inferSelect;
  organization: Pick<
    typeof Organization.$inferSelect,
    "id" | "name" | "slug" | "metadata" | "timezone"
  >;
  creatorRole: MemberRole | null;
  userEmail: string;
};

const MEMO_TTL_MS = 5_000;
const MEMO_MAX = 10_000;
const hashesByKeyId = new Map<string, Set<string>>();
const memo = new LRUCache<string, BearerActorMemoEntry>({
  max: MEMO_MAX,
  ttl: MEMO_TTL_MS,
  ttlAutopurge: true,
  // Expiry/eviction must drop the reverse index too, or hashes leak.
  dispose: (entry, hash) => unindex(hash, entry.keyId),
});

function unindex(hash: string, keyId: string): void {
  const hashes = hashesByKeyId.get(keyId);
  if (!hashes) return;
  hashes.delete(hash);
  if (hashes.size === 0) hashesByKeyId.delete(keyId);
}

export function getBearerActorMemo(hash: string): BearerActorMemoEntry | null {
  return memo.get(hash) ?? null;
}

export function setBearerActorMemo(
  hash: string,
  entry: BearerActorMemoEntry,
): void {
  // Index after set: a replaced entry's dispose has already unindexed the hash.
  memo.set(hash, entry);
  const hashes = hashesByKeyId.get(entry.keyId) ?? new Set<string>();
  hashes.add(hash);
  hashesByKeyId.set(entry.keyId, hashes);
}

const EPOCH_KEY_PREFIX = "apikey:epoch:";
const EPOCH_TTL_SEC = 30 * 24 * 60 * 60;
/** Short enough that a revocation bump is observed on every instance quickly. */
const EPOCH_MEMO_TTL_MS = 2_000;
const epochMemos = new LRUCache<string, { epoch: number | null }>({
  max: MEMO_MAX,
  ttl: EPOCH_MEMO_TTL_MS,
});

/** Revocation epoch; null when Redis is down. `fresh` bypasses the short memo. */
export async function readApiKeyEpoch(
  keyId: string,
  opts?: { fresh?: boolean },
): Promise<number | null> {
  if (!redis) return null;
  if (!opts?.fresh) {
    const memoized = epochMemos.get(keyId);
    if (memoized) return memoized.epoch;
  }
  try {
    const raw = await redis.get<number>(`${EPOCH_KEY_PREFIX}${keyId}`);
    const epoch = raw == null ? 0 : Number(raw);
    epochMemos.set(keyId, { epoch });
    return epoch;
  } catch {
    return null;
  }
}

/** Post-commit epoch bump for in-tx callers (pre-commit bumps race the memo). */
export function evictApiKeyActorCacheAfterCommit(keyId: string): void {
  afterCommit(() => evictApiKeyActorCache(keyId));
}

/** Bumps the key's epoch (other instances re-resolve) and evicts locally. */
export async function evictApiKeyActorCache(keyId: string): Promise<void> {
  epochMemos.delete(keyId);
  const hashes = hashesByKeyId.get(keyId);
  if (hashes) {
    for (const hash of hashes) memo.delete(hash);
    hashesByKeyId.delete(keyId);
  }
  if (!redis) return;
  try {
    const epochKey = `${EPOCH_KEY_PREFIX}${keyId}`;
    await incrWithExpire(redis, epochKey, EPOCH_TTL_SEC);
  } catch (error) {
    console.error("[api-key] epoch bump failed", {
      keyId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
