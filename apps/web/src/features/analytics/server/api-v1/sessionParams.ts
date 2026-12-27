import "server-only";

import { NextRequest } from "next/server";

import { booleanQuery, cursorQuerySchema } from "@hvelv/shared/api/pagination";

import { isoDateQuery } from "@/features/analytics/server/api-v1/schema";
import { ApiError } from "@/lib/api/errors";

/** Dashboard cores read endpoint-specific URL keys; callers declare theirs. */
export type DashboardParamMapping = {
  verifiedKey: string;
  /** Rename v1 aliases before boolean normalization (from -> to). */
  aliases?: Record<string, string> | undefined;
  /** Link-visits core stores since/until as epoch millis; v1 sends ISO. */
  isoDatesAsEpochMillis?: boolean | undefined;
  /** Audit-log core rejects `since` together with `verifiedOnly=true`. */
  rejectSinceWithVerifiedOnly?: boolean | undefined;
  /** Forward-only v1 list: refuse backward navigation parameters. */
  forwardOnly?: boolean | undefined;
  /** Dashboard cores default to 7 days; v1 without start/end is all-time. */
  unboundedAnalyticsRange?: boolean | undefined;
};

function setIfAbsent(params: URLSearchParams, from: string, to: string): void {
  const value = params.get(from);
  if (value !== null && params.get(to) === null) params.set(to, value);
}

/** Map v1 query aliases onto dashboard params when delegating a session request. */
export function v1ToDashboardRequest(
  request: NextRequest,
  mapping: DashboardParamMapping,
): NextRequest {
  const url = new URL(request.url);
  const params = url.searchParams;

  // Reuse the v1 schemas so session and bearer validate identically.
  const limit = params.get("limit");
  params.set(
    "perPage",
    String(cursorQuerySchema.shape.limit.parse(limit ?? undefined)),
  );

  for (const key of ["verifiedOnly", "downloadedOnly"] as const) {
    const raw = params.get(key);
    if (raw !== null) booleanQuery.parse(raw);
  }

  for (const key of ["since", "until", "start", "end"] as const) {
    const raw = params.get(key);
    if (raw !== null) isoDateQuery.parse(raw);
  }

  const cursor = params.get("cursor");
  const startingAfter = params.get("starting_after");
  if (cursor && startingAfter && cursor !== startingAfter) {
    throw new ApiError({
      code: "bad_request",
      message: "`cursor` and `starting_after` must not differ in one request.",
    });
  }
  setIfAbsent(params, "starting_after", "cursor");
  if (
    mapping.forwardOnly &&
    (params.get("before") || params.get("ending_before"))
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Backward pagination is not supported on this list.",
    });
  }
  const before = params.get("before");
  const endingBefore = params.get("ending_before");
  if (before && endingBefore && before !== endingBefore) {
    throw new ApiError({
      code: "bad_request",
      message: "`before` and `ending_before` must not differ in one request.",
    });
  }
  setIfAbsent(params, "ending_before", "before");

  for (const [from, to] of Object.entries(mapping.aliases ?? {})) {
    setIfAbsent(params, from, to);
  }
  setIfAbsent(params, "start", "startDate");
  setIfAbsent(params, "end", "endDate");

  const verifiedOnly = params.get("verifiedOnly");
  if (verifiedOnly !== null) {
    if (
      mapping.rejectSinceWithVerifiedOnly &&
      verifiedOnly === "true" &&
      params.get("since")
    ) {
      throw new ApiError({
        code: "bad_request",
        message: "`verifiedOnly` cannot be used with `since`",
      });
    }
    if (params.get(mapping.verifiedKey) === null) {
      params.set(mapping.verifiedKey, verifiedOnly === "true" ? "1" : "0");
    }
  }

  if (mapping.isoDatesAsEpochMillis) {
    for (const key of ["since", "until"] as const) {
      const raw = params.get(key);
      if (raw === null || /^-?\d+$/.test(raw)) continue;
      // isoDateQuery already validated the ISO form above.
      params.set(key, String(Date.parse(raw)));
    }
  }

  if (
    mapping.unboundedAnalyticsRange &&
    params.get("startDate") === null &&
    params.get("endDate") === null
  ) {
    // Offset ISO avoids the dashboard's date-only exclusive-end day arithmetic.
    params.set("startDate", "1970-01-01T00:00:00.000Z");
    params.set("endDate", "9999-12-31T00:00:00.000Z");
  }

  return new NextRequest(url, {
    method: request.method,
    headers: request.headers,
  });
}
