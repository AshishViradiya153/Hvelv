import "server-only";

import type { RedisStore } from "@/lib/redis";

/** Lua shared across modules to avoid copy-paste drift. */

/** Delete KEYS[1] only while it still holds ARGV[1] (compare-and-delete). */
export const DELETE_IF_OWNER_LUA = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
`;

/** Extend KEYS[1]'s TTL only while it still holds ARGV[1] (lease heartbeat). */
export const EXTEND_IF_OWNER_LUA = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("EXPIRE", KEYS[1], ARGV[2])
end
return 0
`;

/** Set KEYS[1] with a fresh TTL only while it still holds ARGV[1]. */
export const SET_IF_OWNER_LUA = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("SET", KEYS[1], ARGV[2], "EX", ARGV[3])
end
return 0
`;

/** Increment and re-arm expiry; refreshing the TTL on every bump is intentional for monotonic versions. */
export const INCR_WITH_EXPIRE_LUA = `
local value = redis.call("INCR", KEYS[1])
redis.call("EXPIRE", KEYS[1], ARGV[1])
return value
`;

/** Bump KEYS[1], expire it, delete KEYS[2..]. */
export const BUMP_DEL_LUA = `
local value = redis.call("INCR", KEYS[1])
redis.call("EXPIRE", KEYS[1], ARGV[1])
for i = 2, #KEYS do
  redis.call("DEL", KEYS[i])
end
return value
`;

/** Bump KEYS[1..N], delete KEYS[N+1..]. */
export const BUMP_MANY_DEL_LUA = `
local n = tonumber(ARGV[1])
for i = 1, n do
  redis.call("INCR", KEYS[i])
  redis.call("EXPIRE", KEYS[i], ARGV[2])
end
for i = n + 1, #KEYS do
  redis.call("DEL", KEYS[i])
end
return #KEYS
`;

/** Atomic docNames merge: read-modify-write in TS loses concurrent names. */
export const MERGE_DOC_NAME_LUA = `
local raw = redis.call('HGET', KEYS[1], 'docNames')
local list = {}
if raw then list = cjson.decode(raw) end
local found = false
for _, v in ipairs(list) do if v == ARGV[1] then found = true break end end
if not found and #list < 10 then
  list[#list + 1] = ARGV[1]
  redis.call('HSET', KEYS[1], 'docNames', cjson.encode(list))
end
return #list
`;

/** Atomic requestTitle merge (same semantics as the TS merge for
 * non-first writers): equal titles keep, anything else blanks. */
export const MERGE_REQUEST_TITLE_LUA = `
local prior = redis.call('HGET', KEYS[1], 'requestTitle')
local incoming = ARGV[1]
local merged = ''
if prior and prior ~= '' and incoming == prior then merged = prior end
redis.call('HSET', KEYS[1], 'requestTitle', merged)
return merged
`;

/** Typed wrappers over the shared scripts above; domain code should call
 * these instead of raw eval so script/arg/result shapes stay checked. */

export async function deleteIfOwner(
  store: Pick<RedisStore, "eval">,
  key: string,
  owner: string,
): Promise<number> {
  return store.eval<[string], number>(DELETE_IF_OWNER_LUA, [key], [owner]);
}

export async function extendIfOwner(
  store: Pick<RedisStore, "eval">,
  key: string,
  owner: string,
  ttlSeconds: number,
): Promise<number> {
  return store.eval<[string, string], number>(
    EXTEND_IF_OWNER_LUA,
    [key],
    [owner, String(ttlSeconds)],
  );
}

export async function setIfOwner(
  store: Pick<RedisStore, "eval">,
  key: string,
  owner: string,
  value: string,
  ttlSeconds: number,
): Promise<string | number> {
  return store.eval<[string, string, string], string | number>(
    SET_IF_OWNER_LUA,
    [key],
    [owner, value, String(ttlSeconds)],
  );
}

export async function incrWithExpire(
  store: Pick<RedisStore, "eval">,
  key: string,
  ttlSeconds: number,
): Promise<number> {
  return store.eval<[string], number>(
    INCR_WITH_EXPIRE_LUA,
    [key],
    [String(ttlSeconds)],
  );
}

export async function bumpAndDel(
  store: Pick<RedisStore, "eval">,
  versionKey: string,
  ttlSeconds: number,
  deleteKeys: readonly string[],
): Promise<number> {
  return store.eval<[string], number>(
    BUMP_DEL_LUA,
    [versionKey, ...deleteKeys],
    [String(ttlSeconds)],
  );
}

export async function bumpManyAndDel(
  store: Pick<RedisStore, "eval">,
  bumpKeys: readonly string[],
  ttlSeconds: number,
  deleteKeys: readonly string[],
): Promise<number> {
  return store.eval<[string, string], number>(
    BUMP_MANY_DEL_LUA,
    [...bumpKeys, ...deleteKeys],
    [String(bumpKeys.length), String(ttlSeconds)],
  );
}

export async function mergeDocName(
  store: Pick<RedisStore, "eval">,
  key: string,
  name: string,
): Promise<number> {
  return store.eval<[string], number>(MERGE_DOC_NAME_LUA, [key], [name]);
}

export async function mergeRequestTitle(
  store: Pick<RedisStore, "eval">,
  key: string,
  title: string,
): Promise<string> {
  return store.eval<[string], string>(MERGE_REQUEST_TITLE_LUA, [key], [title]);
}
