import type { ZodType } from "zod";

import { withSlug } from "@hvelv/shared/lib/orgSlugResolution";
import { stripUndefined } from "@hvelv/ui/lib/stripUndefined";

import { toRequestError } from "@/lib/api/clientErrors";
import {
  isInternalApiPath,
  SESSION_TRANSPORT,
  TRANSPORT_HEADER,
} from "@/lib/api/transport";

export type OrgFetchInit = Omit<RequestInit, "headers" | "signal"> & {
  headers?: HeadersInit | undefined;
  signal?: AbortSignal | null | undefined;
};

function inputUrl(input: RequestInfo | URL): string {
  return input instanceof URL
    ? input.href
    : typeof input === "string"
      ? input
      : input.url;
}

function toOrgUrl(input: RequestInfo | URL): string {
  const url = inputUrl(input);
  if (typeof input === "string") return withSlug(url);
  // Absolute inputs must reduce to path+search: withSlug only scopes
  // strings starting with /api/.
  try {
    const parsed = new URL(url);
    return withSlug(`${parsed.pathname}${parsed.search}`);
  } catch {
    return withSlug(url);
  }
}

// Keep in sync with lib/api/idempotency.ts IDEMPOTENCY_METHODS.
const IDEMPOTENCY_METHODS = new Set(["POST", "PATCH", "DELETE"]);

/** Mirrors lib/api/idempotency.ts: 2xx is replayed, and a DELETE's 404 too. */
function isReplayable(method: string, status: number): boolean {
  return (
    (status >= 200 && status < 300) || (status === 404 && method === "DELETE")
  );
}

// One key per logical write, not per attempt: retries (same method + URL +
// string body) reuse it, a replayable result drops it so a new identical
// action gets a new key, and an explicit Idempotency-Key header always wins.
const writeKeys = new Map<string, string>();
const MAX_WRITE_KEYS = 100;

function writeKey(signature: string | null): string {
  if (signature === null) return crypto.randomUUID();
  const existing = writeKeys.get(signature);
  if (existing !== undefined) return existing;
  const key = crypto.randomUUID();
  writeKeys.set(signature, key);
  if (writeKeys.size > MAX_WRITE_KEYS) {
    const oldest = writeKeys.keys().next().value;
    if (oldest !== undefined) writeKeys.delete(oldest);
  }
  return key;
}

export async function orgFetch(
  input: RequestInfo | URL,
  init?: OrgFetchInit,
): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  const url = toOrgUrl(input);
  const headers = new Headers(init?.headers);
  // Declare session transport so /api/v1 stays bearer-only for external clients.
  const pathname = url.split("?")[0] ?? url;
  if (
    isInternalApiPath(pathname) ||
    pathname === "/api/v1" ||
    pathname.startsWith("/api/v1/")
  ) {
    headers.set(TRANSPORT_HEADER, SESSION_TRANSPORT);
  }
  let signature: string | null = null;
  if (IDEMPOTENCY_METHODS.has(method)) {
    // The signature identifies an attempt series, not the key itself: two
    // intentional identical actions stay separate because success clears it.
    // Opaque bodies (FormData, Blob, streams) can't be compared safely.
    const body = init?.body;
    signature =
      (input instanceof Request && input.body !== null) ||
      (body != null && typeof body !== "string")
        ? null
        : `${method} ${url} ${typeof body === "string" ? body : ""}`;
    if (!headers.has("Idempotency-Key")) {
      headers.set("Idempotency-Key", writeKey(signature));
    }
  }
  const response = await fetch(url, {
    ...(init ? stripUndefined(init) : {}),
    headers,
  });
  if (signature !== null && isReplayable(method, response.status)) {
    writeKeys.delete(signature);
  }
  return response;
}

async function fetchJsonUnknown(
  input: RequestInfo | URL,
  init?: OrgFetchInit,
): Promise<unknown> {
  const res = await orgFetch(input, init);

  if (!res.ok) {
    if (res.status === 409 && process.env.NODE_ENV !== "production") {
      console.warn("[Fetcher] 409 Conflict detected", {
        url: inputUrl(input),
      });
    }
    // 401 is handled by the auth layer (refreshSession / ClientCacheScope /
    // explicit sign-out). Clearing every cache here would make mounted
    // observers refetch into the same 401 with no identity change.
    throw await toRequestError(res);
  }

  if (res.status === 204) return undefined;
  const text = await res.text();
  if (!text) {
    // A non-204 empty body is a server contract violation, not undefined data.
    throw new Error("Empty response body from API");
  }
  return JSON.parse(text) as unknown;
}

/** The browser-side entry point for a JSON GET. The `JSON` parameter is
 * caller-asserted (no runtime check) — prefer fetcherSchema for new code. */
export async function fetcher<JSON = unknown>(
  input: RequestInfo | URL,
  init?: OrgFetchInit,
): Promise<JSON> {
  return (await fetchJsonUnknown(input, init)) as JSON;
}

/** Schema-validated variant: rejects payloads that drift from `schema`
 * instead of casting them. Throws a generic error (no zod internals). */
export async function fetcherSchema<T>(
  input: RequestInfo | URL,
  schema: ZodType<T>,
  init?: OrgFetchInit,
): Promise<T> {
  const data = await fetchJsonUnknown(input, init);
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    if (process.env.NODE_ENV !== "production") {
      console.error("[Fetcher] Response failed schema validation", {
        url: inputUrl(input).split("?")[0] ?? "",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
          code: issue.code,
        })),
      });
    }
    throw new Error("Invalid API response");
  }
  return parsed.data;
}
