import { LRUCache } from "lru-cache";

export interface LruCacheOptions {
  max: number;
}

export interface LruCache<V> {
  get(key: string): V | undefined;
  set(key: string, value: V, options?: { ttlMs?: number | undefined }): void;
  delete(key: string): void;
  clear(): void;
  readonly size: number;
}

export function createLruCache<V>({ max }: LruCacheOptions): LruCache<V> {
  if (!Number.isInteger(max) || max <= 0) {
    throw new RangeError("createLruCache max must be a positive finite number");
  }
  const cache = new LRUCache<string, V & {}>({ max });
  return {
    get: (key) => cache.get(key),
    set: (key, value, options) => {
      cache.set(
        key,
        value as V & {},
        options?.ttlMs ? { ttl: options.ttlMs } : {},
      );
    },
    delete: (key) => {
      cache.delete(key);
    },
    clear: () => {
      cache.clear();
    },
    get size() {
      return cache.size;
    },
  };
}
