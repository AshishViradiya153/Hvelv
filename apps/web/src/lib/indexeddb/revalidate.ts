"use client";

import { isAccessError } from "@/lib/api/clientErrors";

import {
  dropCacheEntry,
  readCacheEntry,
  touchCacheEntry,
  writeCacheEntry,
  type CacheHandle,
  type CacheRead,
} from "./cache";
import type { CacheFamily } from "./db";
import {
  captureCacheStamp,
  isCacheStampCurrent,
  type CacheStamp,
} from "./scope";

/** Server verdict: 304 reuses what we have; 200 carries the answer, its validator and reuse window. */
export type ServerAnswer<T> =
  | {
      status: 200;
      data: T;
      etag: string | null;
      maxAgeMs: number;
    }
  | {
      status: 304;
      data: null;
      etag: string | null;
      maxAgeMs: number;
    };

type ClientCacheLoad<T> = (init: {
  ifNoneMatch: string | null;
  signal?: AbortSignal | null | undefined;
}) => Promise<ServerAnswer<T>>;

export type FetchWithClientCacheOptions<T> = {
  handle: CacheHandle | null;
  family: CacheFamily;
  load: ClientCacheLoad<T>;
  entry?: CacheRead<T> | null | undefined;
  /** The query's signal: a superseded query must not keep its connection. */
  signal?: AbortSignal | null | undefined;
  onSource?: ((source: "cache" | "server") => void) | undefined;
};

/** The server owns the reuse window, so a cached answer cannot outlive its permission. */
export async function fetchWithClientCache<T>(
  options: FetchWithClientCacheOptions<T>,
): Promise<T> {
  const stamp = captureCacheStamp();
  const entry = options.entry ?? (await readCacheEntry<T>(options.handle));

  // The server granted a window and it is still open: asking again would
  // only repeat the server's own answer.
  if (entry?.isFresh && isCacheStampCurrent(stamp)) {
    options.onSource?.("cache");
    return entry.data;
  }

  let answer: ServerAnswer<T>;
  try {
    answer = await options.load({
      ifNoneMatch: entry?.etag ?? null,
      signal: options.signal,
    });
  } catch (error) {
    // The caller may no longer see this, and the cached answer has to go
    // with the permission.
    if (isAccessError(error)) {
      await dropCacheEntry(options.handle, stamp, { force: true });
    }
    throw error;
  }

  if (answer.status === 304) {
    if (!entry) {
      // The server says nothing has changed, but there is nothing to show:
      // ask again without a validator.
      const fresh = await options.load({
        ifNoneMatch: null,
        signal: options.signal,
      });
      if (fresh.status === 304) {
        throw new Error("The server answered 304 without a validator");
      }
      return cacheAnswer(options, fresh, stamp);
    }
    if (!isCacheStampCurrent(stamp)) {
      const fresh = await options.load({
        ifNoneMatch: null,
        signal: options.signal,
      });
      if (fresh.status === 304) {
        throw new Error("The server answered 304 without a validator");
      }
      return cacheAnswer(options, fresh, stamp);
    }
    // Unchanged: keep the answer, restart the window the server just granted.
    await touchCacheEntry(options.handle, entry.principal, answer, stamp);
    options.onSource?.("server");
    return entry.data;
  }

  return cacheAnswer(options, answer, stamp);
}

async function cacheAnswer<T>(
  options: FetchWithClientCacheOptions<T>,
  answer: Extract<ServerAnswer<T>, { status: 200 }>,
  stamp: CacheStamp,
): Promise<T> {
  await writeCacheEntry({
    handle: options.handle,
    family: options.family,
    data: answer.data,
    etag: answer.etag,
    maxAgeMs: answer.maxAgeMs,
    stamp,
  });
  options.onSource?.("server");
  return answer.data;
}
