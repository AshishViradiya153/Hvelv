"use client";

import type { CacheFamily } from "./db";
import { cacheKeyForUrl } from "./key";
import type { CacheStamp } from "./scope";
import {
  deleteCache,
  readCache,
  touchCache,
  writeCache,
  type CacheRead,
} from "./store";

export type { CacheRead } from "./store";

/** Use the server-resolved org id; a URL slug is user input, not proof of membership. */
export type CacheScope = {
  organizationId?: string | null | undefined;
  organizationSlug?: string | null | undefined;
};

export type CacheHandle = {
  key: string;
  tenant: string;
};

/** Null for unknown tenants: never touch the shared store. */
export function planCache(options: {
  url: string;
  scope: CacheScope;
  rolling?: Record<string, string> | undefined;
}): CacheHandle | null {
  const organizationId = options.scope.organizationId?.trim();
  if (!organizationId) return null;
  return {
    key: cacheKeyForUrl(options.url, organizationId, options.rolling),
    tenant: organizationId,
  };
}

export function readCacheEntry<T>(
  handle: CacheHandle | null,
): Promise<CacheRead<T> | null> {
  if (!handle) return Promise.resolve(null);
  return readCache<T>(handle.key, handle.tenant);
}

export async function writeCacheEntry(options: {
  handle: CacheHandle | null;
  family: CacheFamily;
  data: unknown;
  etag?: string | null | undefined;
  maxAgeMs?: number | undefined;
  stamp?: CacheStamp | undefined;
}): Promise<void> {
  if (!options.handle) return;
  await writeCache<unknown>({
    key: options.handle.key,
    tenant: options.handle.tenant,
    family: options.family,
    data: options.data,
    etag: options.etag,
    maxAgeMs: options.maxAgeMs,
    stamp: options.stamp,
  });
}

export function touchCacheEntry(
  handle: CacheHandle | null,
  principal: string | null,
  updates: { maxAgeMs: number; etag: string | null },
  stamp?: CacheStamp | undefined,
): Promise<void> {
  if (!handle || !principal) return Promise.resolve();
  return touchCache(handle.key, handle.tenant, principal, updates, stamp);
}

export function dropCacheEntry(
  handle: CacheHandle | null,
  stamp?: CacheStamp | undefined,
  options?: { force?: boolean | undefined },
): Promise<void> {
  if (!handle) return Promise.resolve();
  return deleteCache(handle.key, stamp, options);
}
