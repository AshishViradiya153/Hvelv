import "server-only";

import { lookup } from "node:dns/promises";
import type { LookupFunction } from "node:net";

import { isBlockedIpLiteral, isLoopbackAddress } from "@hvelv/object-storage";

/** Shared IP deny-list + short DNS cache for untrusted-host connects, keeping per-request calls off DNS. */

export type SafeHostAddress = { address: string; family: number };

/** Policy refusal (private/reserved target), as opposed to a transient DNS failure. */
export class UnsafeHostError extends Error {
  override name = "UnsafeHostError";
}

const CACHE_TTL_MS = 60_000;
const CACHE_MAX = 1000;
const IP_LITERAL_RE = /^\d+\.\d+\.\d+\.\d+$/;

const cache = new Map<string, { at: number; addresses: SafeHostAddress[] }>();

type SafeHostOptions = { allowPrivate: boolean; allowLoopback: boolean };

function normalizeOpts(opts?: {
  allowPrivate?: boolean | undefined;
  allowLoopback?: boolean | undefined;
}): SafeHostOptions {
  return {
    allowPrivate: opts?.allowPrivate ?? false,
    allowLoopback: opts?.allowLoopback ?? false,
  };
}

function cacheKey(host: string, opts: SafeHostOptions): string {
  return `${opts.allowPrivate ? "p" : "s"}${opts.allowLoopback ? "l" : ""}|${host.toLowerCase()}`;
}

function cacheGet(
  host: string,
  opts: SafeHostOptions,
): SafeHostAddress[] | undefined {
  const key = cacheKey(host, opts);
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.at < CACHE_TTL_MS) return entry.addresses;
  // Expired pins must not hold an eviction slot: a stale DNS answer is the one
  // entry we most want to replace.
  cache.delete(key);
  return undefined;
}

function cacheSet(
  host: string,
  addresses: SafeHostAddress[],
  opts: SafeHostOptions,
): void {
  const key = cacheKey(host, opts);
  if (!cache.has(key) && cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }
  cache.set(key, { at: Date.now(), addresses });
}

function ipLiteral(host: string): SafeHostAddress[] {
  return [{ address: host, family: host.includes(":") ? 6 : 4 }];
}

function assertAddressesAllowed(
  addresses: SafeHostAddress[],
  host: string,
  opts: SafeHostOptions,
): void {
  if (addresses.length === 0) {
    throw new Error(`Host "${host}" resolved to no addresses`);
  }
  for (const a of addresses) {
    // Dev-loopback carve-out: only canonical loopback, only when opted in.
    if (opts.allowLoopback && isLoopbackAddress(a.address)) continue;
    if (isBlockedIpLiteral(a.address, { allowPrivate: opts.allowPrivate })) {
      throw new UnsafeHostError(
        `Host "${host}" must not target a private or reserved IP (${a.address})`,
      );
    }
  }
}

/** Rejects every private/reserved address (IP literals skip DNS). Throws on blocked or unresolvable hosts. */
export async function resolveSafeHostAddresses(
  host: string,
  opts?: {
    allowPrivate?: boolean | undefined;
    allowLoopback?: boolean | undefined;
  },
): Promise<SafeHostAddress[]> {
  const options = normalizeOpts(opts);
  const cached = cacheGet(host, options);
  if (cached) {
    assertAddressesAllowed(cached, host, options);
    return cached;
  }

  let addresses: SafeHostAddress[];

  if (host.includes(":") || IP_LITERAL_RE.test(host)) {
    addresses = ipLiteral(host);
    assertAddressesAllowed(addresses, host, options);
  } else {
    let records: Array<{ address: string; family: number }>;
    try {
      // Bounded resolution: a hanging resolver must not eat the whole
      // task budget before the HTTP deadline even starts.
      records = await Promise.race([
        lookup(host, { all: true, order: "verbatim" }),
        new Promise<never>((_, reject) => {
          setTimeout(
            () => reject(new Error("DNS resolution timed out")),
            5_000,
          ).unref();
        }),
      ]);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Host "${host}" could not be resolved (${reason})`, {
        cause: error,
      });
    }
    addresses = records.map((r) => ({ address: r.address, family: r.family }));
    assertAddressesAllowed(addresses, host, options);
  }

  cacheSet(host, addresses, options);
  return addresses;
}

/** Seed already-validated addresses so a later resolve skips DNS; an invalid seed is dropped. */
export function seedSafeHostCache(
  host: string,
  addresses: SafeHostAddress[],
  opts?: {
    allowPrivate?: boolean | undefined;
    allowLoopback?: boolean | undefined;
  },
): void {
  if (!host || addresses.length === 0) return;
  const options = normalizeOpts(opts);
  try {
    assertAddressesAllowed(addresses, host, options);
    cacheSet(host, addresses, options);
  } catch {
    // The resolve path re-checks and throws.
  }
}

let lookupCursor = 0;

/** Round-robin the validated addresses so one dead IP does not pin every connection. */
export function rotateAddresses(
  addresses: SafeHostAddress[],
): SafeHostAddress[] {
  if (addresses.length < 2) return addresses;
  const offset = lookupCursor++ % addresses.length;
  return [...addresses.slice(offset), ...addresses.slice(0, offset)];
}

/** Socket `lookup` that connects only to already-validated addresses; TLS still uses the original hostname. */
export function pinnedLookup(addresses: SafeHostAddress[]): LookupFunction {
  return ((
    _hostname: string,
    options: { all?: boolean | undefined },
    callback: (
      err: Error | null,
      address?: string | SafeHostAddress[],
      family?: number,
    ) => void,
  ) => {
    const rotated = rotateAddresses(addresses);
    if (options.all) {
      callback(
        null,
        rotated.map(({ address, family }) => ({ address, family })),
      );
      return;
    }
    const first = rotated[0];
    if (!first) {
      callback(new Error("No pinned address available"), "");
      return;
    }
    callback(null, first.address, first.family);
  }) as LookupFunction;
}
