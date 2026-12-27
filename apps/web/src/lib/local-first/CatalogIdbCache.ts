"use client";

import {
  dropCacheEntry,
  planCache,
  readCacheEntry,
  writeCacheEntry,
  type CacheScope,
} from "@/lib/indexeddb/cache";
import type { CacheFamily } from "@/lib/indexeddb/db";
import { captureCacheStamp } from "@/lib/indexeddb/scope";

export interface CatalogCacheOptions {
  family: CacheFamily;
  schemaVersion: number;
}

export interface CatalogCacheHit<TPayload> {
  payload: TPayload;
  etag: string | null;
}

/** Keyed by the same scoped URL as the catalog query, so cache and store cannot describe different things. */
export class CatalogIdbCache<TPayload> {
  private readonly options: CatalogCacheOptions;

  constructor(options: CatalogCacheOptions) {
    this.options = options;
  }

  async get(
    url: string,
    scope: CacheScope,
  ): Promise<CatalogCacheHit<TPayload> | null> {
    const handle = planCache({ url, scope });
    const cached = await readCacheEntry<{
      schemaVersion: number;
      payload: TPayload;
    }>(handle);
    if (!cached) return null;

    if (cached.data.schemaVersion !== this.options.schemaVersion) {
      void dropCacheEntry(handle, captureCacheStamp());
      return null;
    }

    return { payload: cached.data.payload, etag: cached.etag };
  }

  async set(
    url: string,
    scope: CacheScope,
    payload: TPayload,
    etag: string | null,
  ): Promise<void> {
    const handle = planCache({ url, scope });
    await writeCacheEntry({
      handle,
      family: this.options.family,
      data: { schemaVersion: this.options.schemaVersion, payload },
      etag,
      stamp: captureCacheStamp(),
    });
  }

  async drop(url: string, scope: CacheScope): Promise<void> {
    await dropCacheEntry(planCache({ url, scope }), captureCacheStamp());
  }
}
