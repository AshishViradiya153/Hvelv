import { defined } from "@/lib/defined";

import "server-only";

import { Agent as HttpAgent } from "node:http";
import { Agent as HttpsAgent } from "node:https";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { LRUCache } from "lru-cache";

import {
  assertProviderEndpoint,
  isBlockedHostname,
  isLocalhostDevEndpoint,
  normalizeHostname,
  parseEndpoint,
  type StorageProvider,
} from "@hvelv/object-storage";

import { env } from "@/lib/env";
import {
  resolveSafeHostAddresses,
  rotateAddresses,
  seedSafeHostCache,
  type SafeHostAddress,
} from "@/lib/security/resolveSafeHost";
import { voidCallback } from "@/lib/utils/voidCallback";

/** SSRF: validate host+DNS at build, pin sockets at connect, cache per host. */
export type PinnedAddress = SafeHostAddress;
const ALLOW_PRIVATE = env.ALLOW_PRIVATE_STORAGE_ENDPOINTS === true;
const HANDLER_CACHE_MAX = 500;
/** DNS pins refresh on TTL, but eviction destroys live sockets: the TTL must
 *  outlive the longest transfer (ZIP build max 30 min). */
const HANDLER_CACHE_TTL_MS = 60 * 60 * 1000;
/** Per-host socket ceiling. Object storage transfers are serialised per key. */
const AGENT_MAX_SOCKETS = 16;
const AGENT_MAX_FREE_SOCKETS = 4;
const handlerCache = new LRUCache<string, NodeHttpHandler>({
  max: HANDLER_CACHE_MAX,
  ttl: HANDLER_CACHE_TTL_MS,
  ttlAutopurge: true,
  dispose: (handler) => {
    try {
      handler.destroy();
    } catch {
      // Best-effort: the agent is unreachable after eviction either way.
    }
  },
});
export async function assertSafeStorageEndpoint(args: {
  provider: StorageProvider;
  endpoint: string;
  allowPrivate?: boolean | undefined;
}): Promise<PinnedAddress[]> {
  const allowPrivate = args.allowPrivate ?? ALLOW_PRIVATE;
  const parsed = parseEndpoint(args.endpoint);
  const host = normalizeHostname(parsed.hostname);
  // Dev loopback MinIO is exempt from the deny-lists (provider rules).
  const localhostDev = isLocalhostDevEndpoint(args.provider, args.endpoint);
  const effectiveAllowPrivate = allowPrivate || localhostDev;
  // Provider host/HTTPS rules; private endpoints require the opt-in.
  assertProviderEndpoint({
    provider: args.provider,
    endpoint: args.endpoint,
    allowPrivate: effectiveAllowPrivate,
  });
  if (!localhostDev && isBlockedHostname(host)) {
    throw new Error(
      "Object storage endpoint must not use a local/internal hostname",
    );
  }
  return resolveSafeHostAddresses(host, {
    allowPrivate: effectiveAllowPrivate,
    allowLoopback: localhostDev,
  });
}
/** Cached handler: lookup only allows endpoint host or `*.{host}`. */
export function createPinnedRequestHandler(
  endpoint: string,
  addresses?: PinnedAddress[],
  options?: { allowLoopback?: boolean | undefined },
): NodeHttpHandler {
  const parsed = parseEndpoint(endpoint);
  const host = normalizeHostname(parsed.hostname);
  const isHttps = parsed.protocol === "https:";
  // Dev-loopback handlers resolve loopback; keep them out of the strict cache.
  const allowLoopback = options?.allowLoopback ?? false;
  const cacheKey = `${isHttps ? "https" : "http"}:${host}:${allowLoopback ? "dev" : "std"}`;
  const cached = handlerCache.get(cacheKey);
  if (cached) return cached;
  // Seed resolveSafeHost so connect-time lookup skips a second DNS for base host.
  if (addresses && addresses.length > 0) {
    seedSafeHostCache(host, addresses, {
      allowPrivate: ALLOW_PRIVATE,
      allowLoopback,
    });
  }
  const lookup = makeValidatedLookup(host, allowLoopback);
  // Node defaults both pools to Infinity. With up to HANDLER_CACHE_MAX agents
  // cached per host, that is unbounded sockets/fds from a single process.
  const agent = isHttps
    ? new HttpsAgent({
        keepAlive: true,
        lookup,
        maxSockets: AGENT_MAX_SOCKETS,
        maxFreeSockets: AGENT_MAX_FREE_SOCKETS,
      })
    : new HttpAgent({
        keepAlive: true,
        lookup,
        maxSockets: AGENT_MAX_SOCKETS,
        maxFreeSockets: AGENT_MAX_FREE_SOCKETS,
      });
  const handler = new NodeHttpHandler(
    isHttps ? { httpsAgent: agent } : { httpAgent: agent },
  );
  handlerCache.set(cacheKey, handler);
  return handler;
}
/** Agent lookup: deny-list check, then connect to those same addresses. */
function makeValidatedLookup(host: string, allowLoopback: boolean) {
  const lookupAsync = async (
    hostname: string,
    options: {
      all?: boolean | undefined;
    },
    callback: (
      err: NodeJS.ErrnoException | null,
      address: string | SafeHostAddress[],
      family?: number,
    ) => void,
  ) => {
    const h = normalizeHostname(hostname);
    const allowed = h === host || h.endsWith(`.${host}`);
    if (!allowed) {
      const err = new Error(
        `Object storage endpoint attempted to resolve unexpected host "${hostname}"`,
      );
      (err as NodeJS.ErrnoException).code = "ENOTFOUND";
      callback(err, "");
      return;
    }
    if (!allowLoopback && isBlockedHostname(h)) {
      const err = new Error(
        `Object storage endpoint attempted to resolve blocked hostname "${hostname}"`,
      );
      (err as NodeJS.ErrnoException).code = "ENOTFOUND";
      callback(err, "");
      return;
    }
    let addresses: SafeHostAddress[];
    try {
      addresses = await resolveSafeHostAddresses(h, {
        allowPrivate: ALLOW_PRIVATE,
        allowLoopback,
      });
    } catch (error: unknown) {
      const err = error instanceof Error ? error : new Error(String(error));
      (err as NodeJS.ErrnoException).code = "ENOTFOUND";
      callback(err, "");
      return;
    }
    if (options.all) {
      callback(null, rotateAddresses(addresses));
      return;
    }
    const first = defined(rotateAddresses(addresses)[0]);
    callback(null, first.address, first.family);
  };
  return voidCallback(lookupAsync);
}
