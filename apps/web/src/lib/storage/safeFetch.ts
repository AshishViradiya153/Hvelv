import "server-only";

import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { Readable } from "node:stream";

import {
  isBlockedHostname,
  isBlockedIpLiteral,
  normalizeHostname,
} from "@hvelv/object-storage";

import { env } from "@/lib/env";
import {
  pinnedLookup,
  resolveSafeHostAddresses,
  type SafeHostAddress,
} from "@/lib/security/resolveSafeHost";

/** Fetch presigned storage URLs with pinned DNS and revalidated redirects. */

const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_REDIRECTS = 3;
const MAX_RESPONSE_HEADERS = 100;

export function discardResponseBody(response: Response): void {
  void response.body?.cancel().catch(() => undefined);
}

export type StorageFetchOptions = {
  method?: "GET" | "HEAD" | undefined;
  headers?: Record<string, string> | undefined;
  signal?: AbortSignal | undefined;
  /** Inactivity timeout for the socket. */
  timeoutMs?: number | undefined;
  maxRedirects?: number | undefined;
};

function hasPresignSignature(url: URL): boolean {
  // Shape-checked, not presence-only: dummy params must not dress up an
  // arbitrary public URL as a presigned storage URL.
  const signature = url.searchParams.get("X-Amz-Signature");
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  const credential = url.searchParams.get("X-Amz-Credential");
  if (credential) {
    const parts = credential.split("/");
    if (
      parts.length !== 5 ||
      parts[3] !== "s3" ||
      parts[4] !== "aws4_request"
    ) {
      return false;
    }
  } else if (!url.searchParams.has("X-Amz-Algorithm")) {
    return false;
  }
  const expires = url.searchParams.get("X-Amz-Expires");
  if (expires != null) {
    const seconds = Number(expires);
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 15 * 60) {
      return false;
    }
  }
  const date = url.searchParams.get("X-Amz-Date");
  if (date != null && !/^\d{8}T\d{6}Z$/.test(date)) return false;
  return true;
}

export function assertStorageUrlAllowed(
  raw: string | URL,
  opts?: { allowHttp?: boolean | undefined },
): URL {
  let url: URL;
  try {
    url = raw instanceof URL ? new URL(raw.href) : new URL(raw);
  } catch {
    throw new Error("Invalid URL format");
  }

  // Plain HTTP only for explicitly opted-in dev/local storage (MinIO):
  // presigned URLs mirror the endpoint scheme, and local MinIO has no TLS.
  const httpAllowed = opts?.allowHttp === true && url.protocol === "http:";
  if (url.protocol !== "https:" && !httpAllowed) {
    throw new Error("Only HTTPS URLs are allowed");
  }
  if (url.username || url.password) {
    throw new Error("URL must not contain credentials");
  }

  const host = normalizeHostname(url.hostname);
  if (isBlockedHostname(host) || isBlockedIpLiteral(host)) {
    throw new Error("URL host is not allowed");
  }
  // Presigned shape required on every host: known providers recognized directly; unknown hosts are
  // custom storage domains (URLs here are server-minted; DNS pinning + range checks still apply).
  if (!hasPresignSignature(url)) {
    throw new Error("URL must be a presigned object storage URL");
  }

  return url;
}

function assertPublicHttpsUrl(raw: string | URL): URL {
  let url: URL;
  try {
    url = raw instanceof URL ? new URL(raw.href) : new URL(raw);
  } catch {
    throw new Error("Invalid URL format");
  }

  if (url.protocol !== "https:") {
    throw new Error("Only HTTPS URLs are allowed");
  }
  if (url.username || url.password) {
    throw new Error("URL must not contain credentials");
  }

  const host = normalizeHostname(url.hostname);
  if (isBlockedHostname(host) || isBlockedIpLiteral(host)) {
    throw new Error("URL host is not allowed");
  }

  return url;
}

function requestOnce(
  url: URL,
  options: StorageFetchOptions,
  addresses: SafeHostAddress[],
): Promise<IncomingMessage> {
  const isHttps = url.protocol === "https:";
  const requestFn = isHttps ? httpsRequest : httpRequest;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return new Promise<IncomingMessage>((resolve, reject) => {
    const request = requestFn({
      protocol: url.protocol,
      hostname: url.hostname,
      port: url.port ? Number(url.port) : isHttps ? 443 : 80,
      path: `${url.pathname}${url.search}`,
      method: options.method ?? "GET",
      headers: { Accept: "*/*", ...options.headers },
      lookup: pinnedLookup(addresses),
      signal: options.signal,
    });

    request.setTimeout(timeoutMs, () => {
      request.destroy(
        new Error(`Storage fetch timed out after ${timeoutMs}ms`),
      );
    });

    request.once("response", resolve);
    request.once("error", reject);
    request.end();
  });
}

function toResponse(response: IncomingMessage, method: string): Response {
  const headers = new Headers();
  let count = 0;
  for (const [key, value] of Object.entries(response.headers)) {
    if (value === undefined) continue;
    if (count >= MAX_RESPONSE_HEADERS) break;
    count += 1;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, value);
    }
  }

  const status = response.statusCode ?? 502;
  const noBody = method === "HEAD" || status === 204 || status === 304;
  const body = noBody
    ? null
    : (Readable.toWeb(response) as ReadableStream<Uint8Array>);

  return new Response(body, {
    status,
    statusText: response.statusMessage ?? "",
    headers,
  });
}

async function fetchPinned(
  assertUrl: (raw: string | URL) => URL,
  raw: string | URL,
  options: StorageFetchOptions,
  allowPrivate: boolean,
): Promise<Response> {
  let url = assertUrl(raw);
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const addresses = await resolveSafeHostAddresses(
      normalizeHostname(url.hostname),
      { allowPrivate },
    );
    const response = await requestOnce(url, options, addresses);
    const status = response.statusCode ?? 502;

    if (status >= 300 && status < 400) {
      // Caller follows redirects itself (per-hop revalidation loop).
      if (maxRedirects === 0) {
        return toResponse(response, options.method ?? "GET");
      }
      const location = response.headers.location;
      // Drain the redirect body so the socket can be reused/closed cleanly.
      response.resume();
      if (!location) {
        throw new Error("Redirect without Location header");
      }

      let next: URL;
      try {
        next = new URL(location, url);
      } catch {
        throw new Error("Invalid redirect Location");
      }

      url = assertUrl(next);
      continue;
    }

    return toResponse(response, options.method ?? "GET");
  }

  throw new Error("Too many redirects");
}

/** Plain HTTP is allowed only for the explicit dev/local storage opt-in. */
export function storageHttpAllowed(): boolean {
  return (
    env.ALLOW_PRIVATE_STORAGE_ENDPOINTS === true &&
    env.NODE_ENV !== "production"
  );
}

export async function fetchStorageUrl(
  raw: string | URL,
  options: StorageFetchOptions = {},
): Promise<Response> {
  const allowPrivate = env.ALLOW_PRIVATE_STORAGE_ENDPOINTS === true;
  const allowHttp = storageHttpAllowed();
  const assertUrl = (value: string | URL): URL =>
    assertStorageUrlAllowed(value, { allowHttp });
  return fetchPinned(assertUrl, raw, options, allowPrivate);
}

export async function fetchPublicUrl(
  raw: string | URL,
  options: StorageFetchOptions & {
    validateHop?: ((url: URL) => void) | undefined;
  } = {},
): Promise<Response> {
  const { validateHop } = options;
  const assertUrl = validateHop
    ? (u: string | URL): URL => {
        const url = assertPublicHttpsUrl(u);
        validateHop(url);
        return url;
      }
    : assertPublicHttpsUrl;
  return fetchPinned(assertUrl, raw, options, false);
}
