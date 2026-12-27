import "server-only";

import { canonicalEmail } from "@hvelv/shared/lib/recipientEmails";

import { sha256Hex } from "@/lib/crypto/sha256";
import { redis } from "@/lib/redis";
import { valueToText } from "@/lib/utils/text/format";

export type RedisSessionRecord = {
  sessionId: string;
  linkId: string;
  ipAddress: string;
  email?: string | undefined;
  createdAt: string;
  expiresAt: string;
};

export type RedisSessionMeta = {
  sessionId: string;
  createdAt: string;
  expiresAt: string;
};

/** Redis-backed viewer sessions with TTL-bound lookup indexes. */
export function createRedisSessionStore<T extends RedisSessionRecord>(opts: {
  /** Used in log messages only. */
  label: string;
  prefix: string;
  ttlSeconds: number;
  parse: (raw: unknown) => T | null;
  newSessionId: () => string;
}) {
  const { label, prefix, ttlSeconds, parse, newSessionId } = opts;
  // At-rest hashing (BA parity): keys/pointers carry only SHA-256 of
  // the session id, so a Redis dump yields no usable bearer cookie.
  const isStorageId = (value: string) => /^[0-9a-f]{64}$/.test(value);
  const storageId = (sessionId: string) =>
    isStorageId(sessionId) ? sessionId : sha256Hex(sessionId);
  const sessionKey = (sessionId: string) => `${prefix}${storageId(sessionId)}`;
  const emailKey = (linkId: string, email: string) =>
    `${prefix}lookup:${linkId}:${canonicalEmail(email)}`;

  /** Delete lookup indexes only if still owned, so a newer session is not broken. */
  const DELETE_LOOKUPS_IF_OWNER_LUA = `
local sessionCount = tonumber(ARGV[2])
for i = 1, sessionCount do
  redis.call("DEL", KEYS[i])
end
for i = sessionCount + 1, #KEYS do
  if redis.call("GET", KEYS[i]) == ARGV[1] then
    redis.call("DEL", KEYS[i])
  end
end
return 1
`;

  /** CAS rewrite that also resets the TTL to the full window (sliding). */
  const REWRITE_EXTEND_TTL_LUA = `
local ttl = redis.call("PTTL", KEYS[1])
if ttl <= 0 then return 0 end
if redis.call("GET", KEYS[1]) ~= ARGV[3] then return 0 end
redis.call("SET", KEYS[1], ARGV[1], "PX", ARGV[4])
if KEYS[2] then
  local current = redis.call("GET", KEYS[2])
  if (not current) or current == ARGV[2] then
    redis.call("SET", KEYS[2], ARGV[2], "PX", ARGV[4])
  end
end
return 1
`;

  /** Rewrite only if the stored value still matches what we read (CAS). */
  const REWRITE_KEEP_TTL_LUA = `
local ttl = redis.call("PTTL", KEYS[1])
if ttl <= 0 then return 0 end
if redis.call("GET", KEYS[1]) ~= ARGV[3] then return 0 end
redis.call("SET", KEYS[1], ARGV[1], "PX", ttl)
if KEYS[2] then
  local current = redis.call("GET", KEYS[2])
  if (not current) or current == ARGV[2] then
    redis.call("SET", KEYS[2], ARGV[2], "PX", ttl)
  end
end
return 1
`;

  async function deleteIfOwner(
    sessionId: string,
    sessionKeys: string[],
    lookupKeys: string[],
  ): Promise<void> {
    if (!redis) return;
    if (lookupKeys.length === 0) {
      if (sessionKeys.length > 0) await redis.del(...sessionKeys);
      return;
    }
    await redis.eval<[string, string], number>(
      DELETE_LOOKUPS_IF_OWNER_LUA,
      [...sessionKeys, ...lookupKeys],
      [storageId(sessionId), String(sessionKeys.length)],
    );
  }

  async function remove(
    sessionId: string,
    ids?: { linkId?: string | undefined; email?: string | undefined },
  ): Promise<boolean> {
    if (!redis) {
      return false;
    }
    try {
      const lookupKeys: string[] = [];
      if (ids?.linkId) {
        if (ids.email) lookupKeys.push(emailKey(ids.linkId, ids.email));
      }
      if (lookupKeys.length === 0) {
        // The row may already be gone (expired): read it to find the indexes.
        const raw = await redis.get<unknown>(sessionKey(sessionId));
        const session = raw ? parse(raw) : null;
        if (session) {
          if (session.email) {
            lookupKeys.push(emailKey(session.linkId, session.email));
          }
        }
      }

      await deleteIfOwner(sessionId, [sessionKey(sessionId)], lookupKeys);

      return true;
    } catch (error) {
      console.error(`Failed to delete ${label} session:`, error);
      return false;
    }
  }

  async function get(sessionId: string): Promise<T | null> {
    if (!redis) {
      return null;
    }
    try {
      const raw = await redis.get<unknown>(sessionKey(sessionId));
      if (!raw) {
        return null;
      }
      const session = parse(raw);
      if (!session) {
        console.error(`Invalid ${label} session data structure`);
        return null;
      }
      if (new Date() > new Date(session.expiresAt)) {
        await remove(sessionId, {
          linkId: session.linkId,
          email: session.email,
        });
        return null;
      }
      // Stored record carries the hashed id; rehydrate the caller's raw id.
      return { ...session, sessionId };
    } catch (error) {
      console.error(`Failed to get ${label} session:`, error);
      return null;
    }
  }

  async function getByLookup(lookupKey: string): Promise<T | null> {
    if (!redis) {
      return null;
    }
    const sessionRecord = await redis.get<unknown>(lookupKey);
    if (!sessionRecord) {
      return null;
    }
    // Lookup values are storage ids (hashed): fetch the record directly
    // by its hashed key instead of re-deriving through get().
    const storedId = valueToText(sessionRecord);
    if (!storedId || storedId === "null" || storedId === "undefined") {
      return null;
    }
    const raw = await redis.get<unknown>(`${prefix}${storedId}`);
    if (!raw) return null;
    const session = parse(raw);
    if (!session) return null;
    if (new Date() > new Date(session.expiresAt)) return null;
    return session;
  }

  return {
    /** Writes the session and lookup indexes; indexes share the session TTL so they expire together. */
    async create(build: (meta: RedisSessionMeta) => T): Promise<string | null> {
      if (!redis) {
        console.warn(
          `Redis not configured, skipping ${label} session creation`,
        );
        return null;
      }
      try {
        const sessionId = newSessionId();
        const now = new Date();
        const session = build({
          sessionId,
          createdAt: now.toISOString(),
          expiresAt: new Date(now.getTime() + ttlSeconds * 1000).toISOString(),
        });

        const pipeline = redis.pipeline();
        pipeline.set(
          sessionKey(sessionId),
          JSON.stringify({ ...session, sessionId: storageId(sessionId) }),
          {
            ex: ttlSeconds,
          },
        );
        if (session.email) {
          pipeline.set(
            emailKey(session.linkId, session.email),
            storageId(sessionId),
            {
              ex: ttlSeconds,
            },
          );
        }
        await pipeline.exec();

        return sessionId;
      } catch (error) {
        console.error(`Failed to create ${label} session:`, error);
        return null;
      }
    },

    get,

    /** Sliding renewal (CAS; skips write past half the window). Returns
     * live expiresAt for cookie re-issue, or null when refused/gone. */
    async touch(
      sessionId: string,
      expectedLinkId?: string | undefined,
    ): Promise<string | null> {
      if (!redis) return null;
      try {
        const raw = await redis.get<unknown>(sessionKey(sessionId));
        if (!raw) return null;
        const session = parse(raw);
        if (!session) return null;
        if (new Date() > new Date(session.expiresAt)) return null;
        if (expectedLinkId && session.linkId !== expectedLinkId) {
          return null;
        }
        if (
          new Date(session.expiresAt).getTime() - Date.now() >
          ttlSeconds * 500
        ) {
          return session.expiresAt;
        }
        const expected = typeof raw === "string" ? raw : JSON.stringify(raw);
        const extended = {
          ...session,
          sessionId: storageId(sessionId),
          expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
        };
        const written = await redis.eval<
          [string, string, string, string],
          number
        >(
          REWRITE_EXTEND_TTL_LUA,
          extended.email
            ? [sessionKey(sessionId), emailKey(extended.linkId, extended.email)]
            : [sessionKey(sessionId)],
          [
            JSON.stringify(extended),
            storageId(sessionId),
            expected,
            String(ttlSeconds * 1000),
          ],
        );
        return Number(written) === 1 ? extended.expiresAt : null;
      } catch (error) {
        console.error(`Failed to touch ${label} session:`, error);
        return null;
      }
    },

    async getByEmail(linkId: string, email: string): Promise<T | null> {
      if (!redis) {
        return null;
      }
      try {
        const wanted = canonicalEmail(email);
        const session = await getByLookup(emailKey(linkId, wanted));
        // The index can outlive a rewrite or delete: trust only a matching session.
        if (
          !session ||
          session.linkId !== linkId ||
          session.email?.trim().toLowerCase() !== wanted.toLowerCase()
        ) {
          return null;
        }
        return session;
      } catch (error) {
        console.error(`Failed to get ${label} session by email:`, error);
        return null;
      }
    },

    /** Rewrites the session keeping the remaining TTL: the window is fixed at first auth, never sliding. */
    async update(
      sessionId: string,
      apply: (session: T) => T,
    ): Promise<boolean> {
      if (!redis) {
        return false;
      }
      try {
        const raw = await redis.get<unknown>(sessionKey(sessionId));
        if (!raw) {
          return false;
        }
        const expected = typeof raw === "string" ? raw : JSON.stringify(raw);
        const session = parse(raw);
        if (!session) {
          return false;
        }
        if (new Date() > new Date(session.expiresAt)) {
          await remove(sessionId, {
            linkId: session.linkId,
            email: session.email,
          });
          return false;
        }
        const updated = apply({ ...session, sessionId });

        const written = await redis.eval<[string, string, string], number>(
          REWRITE_KEEP_TTL_LUA,
          updated.email
            ? [sessionKey(sessionId), emailKey(updated.linkId, updated.email)]
            : [sessionKey(sessionId)],
          [
            JSON.stringify({ ...updated, sessionId: storageId(sessionId) }),
            storageId(sessionId),
            expected,
          ],
        );
        if (Number(written) !== 1) {
          return false;
        }

        if (session.email && session.email !== updated.email) {
          // Write the new index first, then drop the old one only if it still
          // belongs to this session (a newer session may have taken it over).
          await deleteIfOwner(
            sessionId,
            [],
            [emailKey(session.linkId, session.email)],
          );
        }

        return true;
      } catch (error) {
        console.error(`Failed to update ${label} session:`, error);
        return false;
      }
    },

    remove,
  };
}
