import "server-only";

import { redis, type RedisStore } from "@/lib/redis";
import { valueToText } from "@/lib/utils/text/format";

const KEY_PREFIX = "Hvelv:ba:";

const CACHED_PREFIX = "verification:";

function isCachedKey(key: string): boolean {
  return key.startsWith(CACHED_PREFIX);
}

/** Non-verification keys fall back to DB; warn once per dropped shape. */
const warnedDropBuckets = new Set<string>();
function dropBucket(key: string): string {
  if (!key.includes(":")) {
    if (key.startsWith("active-sessions-")) return "active-sessions";
    if (key.startsWith("revoked-sessions-before-"))
      return "revoked-sessions-before";
    return "token-shaped";
  }
  return key.split(":")[0] ?? "other";
}
function warnDroppedKey(key: string): void {
  const bucket = dropBucket(key);
  if (warnedDropBuckets.has(bucket)) return;
  warnedDropBuckets.add(bucket);
  console.warn(
    `[secondaryStorage] dropping non-verification keys (bucket=${bucket}, DB fallback)`,
  );
}

function storageKey(key: string): string {
  return `${KEY_PREFIX}${key}`;
}

/** better-auth secondary-storage contract. */
export type SecondaryStorage = {
  get: (key: string) => Promise<unknown>;
  set: (key: string, value: string, ttl?: number) => Promise<unknown>;
  delete: (key: string) => Promise<void | null | string>;
  getAndDelete: (key: string) => Promise<unknown>;
  increment: (key: string, ttl: number) => Promise<number>;
};

const INCR_EXPIRE_LUA = `
local value = redis.call("INCR", KEYS[1])
if value == 1 then
  redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]))
elseif redis.call("TTL", KEYS[1]) < 0 then
  -- Repair a key that lost its expiry; otherwise the counter never resets.
  redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]))
end
return value
`;

const REVOKED_MARKER = "__revoked__";

function coerceValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value === REVOKED_MARKER) return null;
  return valueToText(value);
}

function createSecondaryStorage(client: RedisStore): SecondaryStorage {
  return {
    async get(key) {
      if (!isCachedKey(key)) {
        warnDroppedKey(key);
        return null;
      }
      try {
        return coerceValue(await client.get(storageKey(key)));
      } catch (error) {
        console.error("[secondaryStorage] get failed", error);
        return null;
      }
    },

    async getAndDelete(key) {
      if (!isCachedKey(key)) {
        warnDroppedKey(key);
        return null;
      }
      try {
        return coerceValue(await client.getdel(storageKey(key)));
      } catch (error) {
        console.error("[secondaryStorage] getAndDelete failed", error);
        return null;
      }
    },

    async set(key, value, ttl) {
      if (!isCachedKey(key)) {
        warnDroppedKey(key);
        return;
      }
      try {
        const stringValue =
          typeof value === "string" ? value : JSON.stringify(value);
        await client.set(storageKey(key), stringValue, {
          ex: ttl ?? 60 * 60 * 24 * 7,
        });
      } catch (error) {
        console.error("[secondaryStorage] set failed", error);
      }
    },

    async delete(key) {
      if (!isCachedKey(key)) {
        warnDroppedKey(key);
        return;
      }
      const target = storageKey(key);
      try {
        await client.del(target);
      } catch (error) {
        try {
          await client.del(target);
        } catch (retryError) {
          try {
            await client.set(target, REVOKED_MARKER, { ex: 600 });
            console.error(
              "[secondaryStorage] delete tombstoned after retry failure:",
              retryError,
            );
          } catch {
            console.error(
              "[secondaryStorage] delete+tombstone failed, revoke may resurrect until TTL:",
              retryError,
            );
          }
        }
        console.error("[secondaryStorage] delete failed", error);
      }
    },

    async increment(key, ttl) {
      try {
        const value = await client.eval<[string], number>(
          INCR_EXPIRE_LUA,
          [storageKey(key)],
          [String(ttl)],
        );
        return Number(value);
      } catch (error) {
        console.error("[secondaryStorage] increment failed", error);
        // Redis is abuse control, not identity: a local outage must not lock
        // every auth write out of dev. Production stays fail-closed.
        return process.env.NODE_ENV === "production"
          ? Number.MAX_SAFE_INTEGER
          : 1;
      }
    },
  };
}

export const secondaryStorage: SecondaryStorage | undefined = redis
  ? createSecondaryStorage(redis)
  : undefined;
