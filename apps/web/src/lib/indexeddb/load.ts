"use client";

import type { ZodType } from "zod";

import { toRequestError } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import { readClientCacheTtl } from "@/lib/local-first/clientCacheHeaders";

import type { ServerAnswer } from "./revalidate";

export interface ClientCacheInit {
  ifNoneMatch: string | null;
  signal?: AbortSignal | null | undefined;
}

// Carries the cached validator for 304s. Single attempt: most callers run
// in TanStack queryFns under global shouldRetry; audit pollers opt out.
export async function loadForClientCache<T>(
  url: string,
  init: ClientCacheInit,
  schema?: ZodType<T> | undefined,
): Promise<ServerAnswer<T>> {
  if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
  return loadAnswer<T>(url, init, schema);
}

async function loadAnswer<T>(
  url: string,
  init: ClientCacheInit,
  schema?: ZodType<T> | undefined,
): Promise<ServerAnswer<T>> {
  const response = await orgFetch(url, {
    ...(init.ifNoneMatch
      ? { headers: { "If-None-Match": init.ifNoneMatch } }
      : {}),
    ...(init.signal !== undefined && init.signal !== null
      ? { signal: init.signal }
      : {}),
  });

  const etag = response.headers.get("ETag");
  const maxAgeMs = readClientCacheTtl(response);

  if (response.status === 304) {
    return { status: 304, data: null, etag, maxAgeMs };
  }
  if (!response.ok) {
    throw await toRequestError(response);
  }

  const body: unknown = await response.json();
  if (schema) {
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new Error("Invalid API response");
    }
    return { status: 200, data: parsed.data, etag, maxAgeMs };
  }
  return { status: 200, data: body as T, etag, maxAgeMs };
}

/** Fetch with no validator or cache, e.g. a delta page that is not the cached answer. */
export async function loadFromServer<T>(
  url: string,
  signal?: AbortSignal | null,
  schema?: ZodType<T> | undefined,
): Promise<T> {
  const answer = await loadForClientCache<T>(
    url,
    {
      ifNoneMatch: null,
      signal,
    },
    schema,
  );
  if (answer.status === 304) {
    // No validator was sent, so the server has nothing to compare against.
    throw new Error("The server answered 304 without a validator");
  }
  return answer.data;
}
