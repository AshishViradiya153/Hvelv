"use client";

import { getCacheDb, type CacheFamily } from "./db";
import {
  CACHE_MAX_AGE_MS,
  evictIfNeeded,
  maxEntryBytes,
  serializedSize,
} from "./policy";
import {
  cacheEpoch,
  currentPrincipal,
  isCacheStampCurrent,
  type CacheStamp,
} from "./scope";

function errorLabel(error: unknown): string {
  return error instanceof Error
    ? `${error.name}: ${error.message}`
    : String(error);
}

/** Non-reversible key fingerprint for logs: a key can carry a viewer's address. */
async function keyFingerprint(key: string): Promise<string> {
  try {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(key),
    );
    return Array.from(new Uint8Array(digest).slice(0, 4))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return "redacted";
  }
}

export type CacheRead<T> = {
  data: T;
  storedAt: number;
  principal: string;
  etag: string | null;
  maxAgeMs: number;
  isFresh: boolean;
};

export type CacheWrite<T> = {
  key: string;
  tenant: string;
  family: CacheFamily;
  data: T;
  etag?: string | null | undefined;
  maxAgeMs?: number | undefined;
  stamp?: CacheStamp | undefined;
};

export async function readCache<T>(
  key: string,
  tenant: string,
): Promise<CacheRead<T> | null> {
  const principal = currentPrincipal();
  if (!principal) return null;

  try {
    const db = await getCacheDb();
    const entry = await db.responses.get(key);
    if (!entry) return null;

    if (entry.principal !== principal || entry.tenant !== tenant) {
      void deleteCache(
        key,
        { principal: entry.principal, epoch: cacheEpoch() },
        { force: true },
      );
      return null;
    }

    const now = Date.now();
    if (entry.storedAt > now) {
      void deleteCache(key);
      return null;
    }
    const age = now - entry.storedAt;

    // Retention is a hard bound, not a sweep that happens to run.
    if (age >= CACHE_MAX_AGE_MS) {
      void deleteCache(key);
      return null;
    }

    return {
      data: entry.data as T,
      storedAt: entry.storedAt,
      principal: entry.principal,
      etag: entry.etag,
      maxAgeMs: entry.maxAgeMs,
      isFresh: entry.maxAgeMs > 0 && age < entry.maxAgeMs,
    };
  } catch (e) {
    console.warn("[client-cache] read failed", errorLabel(e), {
      key: await keyFingerprint(key),
    });
    return null;
  }
}

export async function writeCache<T>({
  key,
  tenant,
  family,
  data,
  etag,
  maxAgeMs = 0,
  stamp,
}: CacheWrite<T>): Promise<void> {
  const principal = currentPrincipal();
  if (!principal) return;
  if (stamp && !isCacheStampCurrent(stamp, principal)) return;

  const stamped = stamp?.epoch ?? cacheEpoch();
  const size = serializedSize(data);
  if (size > maxEntryBytes(family)) return;

  const storedAt = Date.now();

  try {
    const db = await getCacheDb();
    await db.transaction("rw", db.responses, db.sizes, async () => {
      await db.responses.put({
        id: key,
        tenant,
        principal,
        family,
        etag: etag ?? null,
        maxAgeMs,
        storedAt,
        data,
      });
      await db.sizes.put({ id: key, family, size, storedAt });
    });

    if (!isCacheStampCurrent({ principal, epoch: stamped })) {
      await deleteCache(key, { principal, epoch: stamped }, { force: true });
      return;
    }

    await evictIfNeeded(family);
  } catch (e) {
    console.warn("[client-cache] write failed", errorLabel(e), {
      key: await keyFingerprint(key),
    });
  }
}

/** A 304 restarts the server-granted reuse window from now. */
export async function touchCache(
  key: string,
  tenant: string,
  principal: string,
  updates: { maxAgeMs: number; etag: string | null },
  stamp?: CacheStamp | undefined,
): Promise<void> {
  const current = currentPrincipal();
  if (!current || current !== principal) return;
  if (stamp && !isCacheStampCurrent(stamp, current)) return;
  const stamped = stamp?.epoch ?? cacheEpoch();
  const now = Date.now();

  try {
    const db = await getCacheDb();
    await db.transaction("rw", db.responses, db.sizes, async () => {
      const entry = await db.responses.get(key);
      if (!entry || entry.tenant !== tenant || entry.principal !== principal) {
        return;
      }
      await db.responses.put({
        ...entry,
        storedAt: now,
        maxAgeMs: updates.maxAgeMs,
        etag: updates.etag ?? entry.etag,
      });
      const size = await db.sizes.get(key);
      if (size) await db.sizes.put({ ...size, storedAt: now });
    });

    if (!isCacheStampCurrent({ principal, epoch: stamped })) {
      await deleteCache(key, { principal, epoch: stamped }, { force: true });
    }
  } catch (e) {
    console.warn("[client-cache] touch failed", errorLabel(e), {
      key: await keyFingerprint(key),
    });
  }
}

/** Drop an entry the caller may no longer see. */
export async function deleteCache(
  key: string,
  stamp?: CacheStamp | undefined,
  options?: { force?: boolean | undefined },
): Promise<void> {
  // force skips the stamp-currency gate for writer cleanup: the stamp is
  // stale by construction there, and the tx guard below still scopes the
  // delete to entries carrying the caller's own principal.
  if (stamp && !options?.force && !isCacheStampCurrent(stamp)) return;
  const principal = currentPrincipal();
  if (!principal) return;
  try {
    const db = await getCacheDb();
    await db.transaction("rw", db.responses, db.sizes, async () => {
      const entry = await db.responses.get(key);
      if (entry && entry.principal !== principal) {
        // Writer cleanup: entry carries the caller's stamp principal.
        if (!(stamp && entry.principal === stamp.principal)) return;
      }
      await db.responses.delete(key);
      await db.sizes.delete(key);
    });
  } catch (e) {
    console.warn("[client-cache] delete failed", errorLabel(e), {
      key: await keyFingerprint(key),
    });
  }
}
