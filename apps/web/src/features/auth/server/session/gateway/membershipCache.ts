import "server-only";

import { LRUCache } from "lru-cache";
import { z } from "zod";

import { db } from "@hvelv/db";
import {
  asOrganizationId,
  memberIdSchema,
  organizationIdSchema,
  userIdSchema,
} from "@hvelv/shared/lib/ids";

import { redis } from "@/lib/redis";
import { bumpAndDel, bumpManyAndDel } from "@/lib/redisScripts";
import { singleflight } from "@/lib/utils/async/singleflight";
import { withTimeout } from "@/lib/utils/async/withTimeout";

export { singleflight };

/** TTL backstops invalidation; explicit version bump is authoritative. */
const REDIS_TTL_SEC = 120;

/** Only has to outlive a membership change, not the cache entries. */
const VERSION_TTL_SEC = 7 * 24 * 60 * 60;

const MEMORY_TTL_MS = 10_000;

/** Negative (not-a-member / org-missing) entries: short-lived, version-guarded
 *  like positives, and deleted by the same invalidation path. */
const NEGATIVE_REDIS_TTL_SEC = 30;
const NEGATIVE_MEMORY_TTL_MS = 15_000;
const MEMORY_JITTER_MS = 5_000;
const MEMORY_MAX = 10_000;

// Fixed 3-role payloads.
const ID_PREFIX = "Hvelv:membership:v1";
const SLUG_PREFIX = "Hvelv:membershipBySlug:v1";
const VERSION_PREFIX = "Hvelv:membership:ver:v1";

const entrySchema = z.object({
  memberId: memberIdSchema,
  userId: userIdSchema,
  organizationId: organizationIdSchema,
  role: z.enum(["owner", "admin", "member"]),
  organization: z.object({
    id: organizationIdSchema,
    name: z.string(),
    slug: z.string(),
    metadata: z.string().nullable(),
    timezone: z.string().nullable().optional().default(null),
  }),
});

type Entry = z.infer<typeof entrySchema>;

const negativeEntrySchema = z.discriminatedUnion("kind", [
  z.object({
    negative: z.literal(true),
    kind: z.literal("org_missing"),
    organizationId: z.null(),
  }),
  z.object({
    negative: z.literal(true),
    kind: z.literal("not_member"),
    organizationId: organizationIdSchema,
  }),
]);

export type NegativeEntry = z.infer<typeof negativeEntrySchema>;

export type CachedMembership = Entry | NegativeEntry;

export function isNegativeEntry(
  value: CachedMembership,
): value is NegativeEntry {
  return "negative" in value;
}

export type CacheSource = "memory" | "redis" | "miss";

function idKey(userId: string, organizationId: string) {
  return `${ID_PREFIX}:${userId}:${organizationId}`;
}

function slugKey(userId: string, slug: string) {
  return `${SLUG_PREFIX}:${userId}:${slug}`;
}

function versionKey(userId: string) {
  return `${VERSION_PREFIX}:${userId}`;
}

const VERSION_MEMO_TTL_MS = 5_000;
const versionMemos = new Map<string, { version: string; at: number }>();

function memoizedVersion(userId: string): string | null {
  const memo = versionMemos.get(userId);
  if (!memo || Date.now() - memo.at > VERSION_MEMO_TTL_MS) return null;
  return memo.version;
}

function rememberVersion(userId: string, version: string): void {
  if (versionMemos.size > 10_000) versionMemos.clear();
  versionMemos.set(userId, { version, at: Date.now() });
}

/** Bumped on invalidation so a racing read cannot re-cache stale data. */
const VERSIONED_WRITE_LUA = `
local current = redis.call("GET", KEYS[1])
if current == false then current = "0" end
if current ~= ARGV[1] then return 0 end
redis.call("SET", KEYS[2], ARGV[2], "EX", ARGV[3])
redis.call("SET", KEYS[3], ARGV[2], "EX", ARGV[3])
return 1
`;

/** Version-guarded dual write; returns 1 when the version still matched. */
async function applyVersionedWrite(
  store: NonNullable<typeof redis>,
  versionKey: string,
  primaryKey: string,
  secondaryKey: string,
  version: string,
  payload: string,
  ttlSeconds: number,
): Promise<number> {
  return store.eval<[string, string, string], number>(
    VERSIONED_WRITE_LUA,
    [versionKey, primaryKey, secondaryKey],
    [version, payload, String(ttlSeconds)],
  );
}

/** Process-wide epoch: a per-key map resets on eviction. */
let invalidationEpoch = 0;

function bump(): void {
  invalidationEpoch += 1;
}

export type Snapshot = {
  epoch: number;
  /** Shared invalidation version, read before the database lookup. */
  version: string;
};

function isWritable(snapshot: Snapshot): boolean {
  return invalidationEpoch === snapshot.epoch;
}

export function takeSnapshot(): Snapshot {
  return { epoch: invalidationEpoch, version: "" };
}

type CachedEntry = { entry: CachedMembership; version: string };

const memory = new LRUCache<string, CachedEntry>({
  max: MEMORY_MAX,
  ttl: MEMORY_TTL_MS,
  updateAgeOnGet: false,
  ttlAutopurge: true,
});

function storeMemory(entry: Entry, version: string): void {
  const ttl = MEMORY_TTL_MS + Math.floor(Math.random() * MEMORY_JITTER_MS);
  const cached = { entry, version };
  memory.set(idKey(entry.userId, entry.organizationId), cached, { ttl });
  memory.set(slugKey(entry.userId, entry.organization.slug), cached, { ttl });
}

function storeNegativeMemory(
  args: { userId: string; organizationId: string | null; slug: string | null },
  negative: NegativeEntry,
  version: string,
): void {
  const cached: CachedEntry = { entry: negative, version };
  if (args.organizationId) {
    memory.set(idKey(args.userId, args.organizationId), cached, {
      ttl: NEGATIVE_MEMORY_TTL_MS,
    });
  }
  if (args.slug) {
    memory.set(slugKey(args.userId, args.slug), cached, {
      ttl: NEGATIVE_MEMORY_TTL_MS,
    });
  }
}

function evictMemory(args: {
  userId: string;
  organizationId: string;
  slug?: string | null | undefined;
}): string | null {
  const byId = idKey(args.userId, args.organizationId);
  const hit = memory.get(byId);
  const slug =
    args.slug ||
    (hit && !isNegativeEntry(hit.entry) ? hit.entry.organization.slug : null);

  bump();
  versionMemos.delete(args.userId);
  memory.delete(byId);

  if (slug) {
    memory.delete(slugKey(args.userId, slug));
  }
  return slug;
}

function parseEntry(raw: unknown): Entry | null {
  const parsed = entrySchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

const versionedPayloadSchema = z.object({
  v: z.string(),
  entry: z.unknown(),
});

/** Adopt entries only when embedded version equals current; stale aliases must not resurrect revoked access. */
function parseVersionedCached(
  raw: unknown,
): { version: string; entry: CachedMembership } | null {
  const wrapper = versionedPayloadSchema.safeParse(raw);
  if (!wrapper.success) return null;
  const entry = parseEntry(wrapper.data.entry);
  if (entry) return { version: wrapper.data.v, entry };
  const negative = negativeEntrySchema.safeParse(wrapper.data.entry);
  return negative.success
    ? { version: wrapper.data.v, entry: negative.data }
    : null;
}

function entryMatches(
  entry: CachedMembership,
  expected: {
    userId: string;
    organizationId?: string | undefined;
    slug?: string | undefined;
  },
): boolean {
  if (isNegativeEntry(entry)) {
    return (
      entry.organizationId === null ||
      expected.organizationId === undefined ||
      entry.organizationId === expected.organizationId
    );
  }
  if (entry.userId !== expected.userId) return false;
  if (
    expected.organizationId !== undefined &&
    entry.organizationId !== expected.organizationId
  ) {
    return false;
  }
  if (
    expected.slug !== undefined &&
    entry.organization.slug !== expected.slug
  ) {
    return false;
  }
  return true;
}

const REDIS_OP_TIMEOUT_MS = 800;
const REDIS_TIMEOUT = Symbol("redis-timeout");

/** Fail open on slow Redis: caches degrade to memory/DB instead of stalling. */
function withRedisTimeout<T>(
  promise: Promise<T>,
): Promise<T | typeof REDIS_TIMEOUT> {
  return withTimeout(promise, REDIS_TIMEOUT, REDIS_OP_TIMEOUT_MS);
}

class MembershipCache {
  readMemoryOrg(
    userId: string,
    organizationId: string,
    snapshot?: Snapshot,
  ): CachedMembership | null {
    return this.readMemory(idKey(userId, organizationId), snapshot, {
      userId,
      organizationId,
    });
  }

  readMemorySlug(
    userId: string,
    slug: string,
    snapshot?: Snapshot,
  ): CachedMembership | null {
    return this.readMemory(slugKey(userId, slug), snapshot, { userId, slug });
  }

  private readMemory(
    key: string,
    snapshot: Snapshot | undefined,
    expected: {
      userId: string;
      organizationId?: string | undefined;
      slug?: string | undefined;
    },
  ): CachedMembership | null {
    const cached = memory.get(key);
    if (!cached) return null;
    const current = memoizedVersion(expected.userId);
    if (current === null) {
      if (redis) return null;
    } else if (cached.version !== current) {
      // No empty-version wildcard: a "" entry (Redis-timeout store) must not
      // survive a known current version. An uninitialized snapshot ("")
      // defers to this memo check instead of rejecting every warm hit.
      return null;
    }
    if (
      snapshot &&
      snapshot.version !== "" &&
      cached.version !== snapshot.version
    )
      return null;
    if (!entryMatches(cached.entry, expected)) return null;
    return cached.entry;
  }

  /** Shared cache read: value + version in one round trip. */
  private async redisLookup(
    userId: string,
    key: string,
    snapshot: Snapshot,
    expected: {
      organizationId?: string | undefined;
      slug?: string | undefined;
    },
  ): Promise<CachedMembership | null> {
    if (!redis) return null;
    try {
      const result = await withRedisTimeout(
        redis.mget<string[]>(versionKey(userId), key),
      );
      if (result === REDIS_TIMEOUT) {
        // Slow Redis: do not poison the version memo with "0".
        return null;
      }
      const [version, raw] = result;
      snapshot.version = version ?? "0";
      rememberVersion(userId, snapshot.version);
      if (!raw) return null;
      const parsed = parseVersionedCached(raw);
      if (!parsed || !isWritable(snapshot)) return null;
      // Version-bound: an entry written under an older version (orphaned
      // alias key) must never be adopted under the current version.
      if (parsed.version !== snapshot.version) return null;
      if (!entryMatches(parsed.entry, { userId, ...expected })) return null;
      if (!isNegativeEntry(parsed.entry))
        storeMemory(parsed.entry, snapshot.version);
      return parsed.entry;
    } catch {
      return null;
    }
  }

  redisByOrg(
    userId: string,
    organizationId: string,
    snapshot: Snapshot,
  ): Promise<CachedMembership | null> {
    return this.redisLookup(userId, idKey(userId, organizationId), snapshot, {
      organizationId,
    });
  }

  redisBySlug(
    userId: string,
    slug: string,
    snapshot: Snapshot,
  ): Promise<CachedMembership | null> {
    return this.redisLookup(userId, slugKey(userId, slug), snapshot, { slug });
  }

  /** Authoritative reads still learn the version, or the write is rejected. */
  async readVersion(userId: string, snapshot: Snapshot): Promise<void> {
    const client = redis;
    if (!client) return;
    const memo = memoizedVersion(userId);
    if (memo !== null) {
      snapshot.version = memo;
      return;
    }
    try {
      const version = await singleflight(`membership:ver:${userId}`, () =>
        withRedisTimeout(client.get<string>(versionKey(userId))),
      );
      if (version === REDIS_TIMEOUT) {
        snapshot.version = memoizedVersion(userId) ?? "";
        return;
      }
      snapshot.version = version ?? "0";
      rememberVersion(userId, snapshot.version);
    } catch {
      snapshot.version = memoizedVersion(userId) ?? "0";
    }
  }

  async set(membership: Entry, snapshot: Snapshot): Promise<void> {
    let entry: Entry;
    try {
      entry = entrySchema.parse(membership);
    } catch {
      return;
    }

    const byId = idKey(entry.userId, entry.organizationId);
    const bySlug = slugKey(entry.userId, entry.organization.slug);
    if (!isWritable(snapshot)) return;

    // Optimistic local store: follow-up requests hit memory immediately even
    // while the shared write is in flight (evicted below if the guard rejects).
    storeMemory(entry, snapshot.version);

    if (redis) {
      try {
        const jitterSec = Math.floor(Math.random() * 20);
        const applied = await applyVersionedWrite(
          redis,
          versionKey(entry.userId),
          byId,
          bySlug,
          snapshot.version,
          JSON.stringify({ v: snapshot.version, entry }),
          REDIS_TTL_SEC + jitterSec,
        );
        // Membership changed mid-read: don't keep the optimistic local copy.
        if (applied !== 1) {
          evictMemory({
            userId: entry.userId,
            organizationId: entry.organizationId,
            slug: entry.organization.slug,
          });
        }
      } catch {
        // Shared cache down; the local one still serves this value.
      }
    }
  }

  /** Cache a definitive not-a-member / org-missing result (version-guarded). */
  async setNegative(
    args:
      | {
          userId: string;
          organizationId: string;
          slug: string | null;
          kind: "not_member";
        }
      | {
          userId: string;
          slug: string | null;
          kind: "org_missing";
        },
    snapshot: Snapshot,
  ): Promise<void> {
    if (!isWritable(snapshot)) return;
    const negative: NegativeEntry =
      args.kind === "org_missing"
        ? { negative: true, kind: "org_missing", organizationId: null }
        : {
            negative: true,
            kind: "not_member",
            organizationId: asOrganizationId(args.organizationId),
          };
    storeNegativeMemory(
      {
        userId: args.userId,
        organizationId: args.kind === "not_member" ? args.organizationId : null,
        slug: args.slug,
      },
      negative,
      snapshot.version,
    );

    if (!redis) return;
    const byId =
      args.kind === "not_member"
        ? idKey(args.userId, args.organizationId)
        : null;
    const bySlug = args.slug ? slugKey(args.userId, args.slug) : null;
    const primaryKey = byId ?? bySlug;
    const secondaryKey = bySlug ?? byId;
    if (!primaryKey || !secondaryKey) return;
    try {
      const applied = await applyVersionedWrite(
        redis,
        versionKey(args.userId),
        primaryKey,
        secondaryKey,
        snapshot.version,
        JSON.stringify({ v: snapshot.version, entry: negative }),
        NEGATIVE_REDIS_TTL_SEC,
      );
      if (applied !== 1) {
        evictMemory({
          userId: args.userId,
          organizationId: args.kind === "not_member" ? args.organizationId : "",
          slug: args.slug,
        });
      }
    } catch {
      // Shared cache down; the local one still serves this value.
    }
  }

  private async findSlug(args: {
    userId: string;
    organizationId: string;
    slug?: string | null | undefined;
  }): Promise<string | null> {
    if (args.slug) return args.slug;

    const hit = memory.get(idKey(args.userId, args.organizationId));
    if (hit && !isNegativeEntry(hit.entry)) return hit.entry.organization.slug;

    if (redis) {
      try {
        const cached = parseVersionedCached(
          await redis.get<unknown>(idKey(args.userId, args.organizationId)),
        );
        if (cached && !isNegativeEntry(cached.entry)) {
          return cached.entry.organization.slug;
        }
      } catch {
        // Redis blip: fall through to DB.
      }
    }

    try {
      const org = await db.query.Organization.findFirst({
        columns: { slug: true },
        where: { id: args.organizationId },
      });
      return org?.slug ?? null;
    } catch {
      return null;
    }
  }

  async invalidate(args: {
    userId: string;
    organizationId: string;
    slug?: string | null | undefined;
  }): Promise<void> {
    // Local revocation first (synchronous) so this instance stops serving the
    // stale actor immediately; slug discovery only affects Redis key cleanup.
    evictMemory({ ...args, slug: args.slug ?? null });
    const slug = await this.findSlug(args);

    if (!redis) return;
    try {
      const deleteKeys = [idKey(args.userId, args.organizationId)];
      if (slug) deleteKeys.push(slugKey(args.userId, slug));
      await bumpAndDel(
        redis,
        versionKey(args.userId),
        VERSION_TTL_SEC,
        deleteKeys,
      );
    } catch (error) {
      console.error("[membership-cache] invalidate failed", {
        organizationId: args.organizationId,
        error,
      });
    }
  }

  async invalidateMany(
    userIds: string[],
    organizationId: string,
    slug?: string | null,
  ): Promise<void> {
    if (userIds.length === 0) return;

    const orgSlug =
      slug ||
      (userIds[0]
        ? await this.findSlug({
            userId: userIds[0],
            organizationId,
            slug,
          })
        : null);

    const keys: string[] = [];
    for (const userId of userIds) {
      const s = evictMemory({ userId, organizationId, slug: orgSlug });
      keys.push(idKey(userId, organizationId));
      if (s) keys.push(slugKey(userId, s));
    }

    const client = redis;
    if (!client) return;
    try {
      const versionKeys = userIds.map((userId) => versionKey(userId));
      await bumpManyAndDel(client, versionKeys, VERSION_TTL_SEC, keys);
    } catch (error) {
      console.error("[membership-cache] invalidate_many failed", {
        organizationId,
        count: userIds.length,
        error,
      });
    }
  }
}
export const membershipCache = new MembershipCache();

export function invalidateMembership(args: {
  userId: string;
  organizationId: string;
  slug?: string | null | undefined;
}): Promise<void> {
  return membershipCache.invalidate(args);
}

export function invalidateOrgMembers(args: {
  userIds: string[];
  organizationId: string;
  slug?: string | null | undefined;
}): Promise<void> {
  return membershipCache.invalidateMany(
    args.userIds,
    args.organizationId,
    args.slug,
  );
}
