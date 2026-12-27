import { LRUCache } from "lru-cache";

interface LRUCacheOptions {
  maxSize?: number | undefined;
  ttl?: number | undefined;
}

const NULL_SENTINEL = Symbol("cache.null");
const UNDEFINED_SENTINEL = Symbol("cache.undefined");

/** Memoizes results, including null/undefined, so misses are not recomputed. */
function cachedFnWithKey<TArgs extends unknown[], TOutput>(
  fn: (...args: TArgs) => TOutput,
  keyFn: (...args: TArgs) => string,
  options: LRUCacheOptions = {},
): (...args: TArgs) => TOutput {
  const max = options.maxSize ?? 1000;
  const cache = new LRUCache<
    string,
    NonNullable<TOutput> | typeof NULL_SENTINEL | typeof UNDEFINED_SENTINEL
  >({
    max,
    ...(options.ttl !== undefined ? { ttl: options.ttl } : {}),
    updateAgeOnGet: true,
  });

  return (...args: TArgs): TOutput => {
    const key = keyFn(...args);
    const cached = cache.get(key);

    if (cached === NULL_SENTINEL) {
      return null as TOutput;
    }

    if (cached === UNDEFINED_SENTINEL) {
      return undefined as TOutput;
    }

    if (cached !== undefined) {
      return cached;
    }

    const result = fn(...args);
    if (result === null) {
      cache.set(key, NULL_SENTINEL);
    } else if (result === undefined) {
      cache.set(key, UNDEFINED_SENTINEL);
    } else {
      cache.set(key, result);
    }
    return result;
  };
}

/** Keyed by `String(input)`, so distinct inputs that stringify alike share a cache entry. */
export function createCachedFunction<TInput, TOutput>(
  fn: (input: TInput) => TOutput,
  options: LRUCacheOptions = {},
): (input: TInput) => TOutput {
  return cachedFnWithKey(fn, (input) => String(input), options);
}
