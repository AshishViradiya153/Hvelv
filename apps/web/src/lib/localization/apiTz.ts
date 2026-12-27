import type { CreatedAtBoundResolver } from "@/features/content/shared/tables/params/tableParams";
import { ApiError } from "@/lib/api/errors";
import { parseAnalyticsUrlBound } from "@/lib/localization/analyticsRangeUrl";
import { normalizeTimeZone } from "@/lib/localization/tz";

function parseTimezoneQueryParam(
  value: string | null | undefined,
  fallback = "UTC",
): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    return normalizeTimeZone(fallback) ?? "UTC";
  }
  const resolved = normalizeTimeZone(trimmed);
  if (!resolved) {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid timezone: ${trimmed}`,
    });
  }
  return resolved;
}

export function tzFromParams(
  searchParams: URLSearchParams,
  orgTimezone?: string | null,
): string {
  const fallback = normalizeTimeZone(orgTimezone) ?? "UTC";
  return parseTimezoneQueryParam(searchParams.get("timezone"), fallback);
}

/** Bucketing endpoints require tz or org zone (never silent UTC). */
export function tzRequiredFromParams(
  searchParams: URLSearchParams,
  orgTimezone?: string | null,
): string {
  const explicit = normalizeTimeZone(searchParams.get("timezone"));
  if (explicit) return explicit;
  const org = normalizeTimeZone(orgTimezone);
  if (org) return org;
  if (searchParams.get("timezone")?.trim()) {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid timezone: ${searchParams.get("timezone")?.trim()}`,
    });
  }
  throw new ApiError({
    code: "bad_request",
    message:
      "timezone query parameter is required (or set an organization timezone)",
  });
}

/** Strict bound resolver: in-zone parsing, invalid fails closed (400). */
export function timezoneBoundResolver(
  timeZone: string,
): CreatedAtBoundResolver {
  return (raw, role) => {
    const parsed = parseAnalyticsUrlBound(raw, timeZone, role);
    if (!parsed) {
      throw new ApiError({
        code: "bad_request",
        message: `Invalid date bound: ${raw}`,
      });
    }
    return parsed;
  };
}
