import "server-only";

import { NextResponse } from "next/server";

import { CLIENT_CACHE_TTL_HEADER } from "@/lib/local-first/clientCacheHeaders";
import { ifNoneMatchSatisfied } from "@/lib/storage/httpEtag";

/** Principal-scoped reuse window (TTL header, not browser Cache-Control). */
export function clientCacheHeaders(options: {
  etag?: string | null | undefined;
  maxAgeSeconds?: number | undefined;
}): Headers {
  const headers = new Headers();
  if (options.etag) headers.set("ETag", options.etag);
  const maxAge = options.maxAgeSeconds ?? 0;
  if (maxAge > 0) headers.set(CLIENT_CACHE_TTL_HEADER, String(maxAge));
  return headers;
}

export function isUnchanged(request: Request, etag: string): boolean {
  return ifNoneMatchSatisfied(request.headers.get("if-none-match"), etag);
}

export function cachedAnalyticsResponse(
  _request: Request,
  data: unknown,
  maxAgeSeconds = 60,
): NextResponse {
  return NextResponse.json(data, {
    headers: clientCacheHeaders({ maxAgeSeconds }),
  });
}

export function notModifiedResponse(options: {
  etag: string;
  maxAgeSeconds?: number | undefined;
}): NextResponse {
  return new NextResponse(null, {
    status: 304,
    headers: clientCacheHeaders(options),
  });
}
