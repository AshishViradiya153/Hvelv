import "server-only";

import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import {
  ANALYTICS_DEFAULT_PER_PAGE,
  ANALYTICS_MAX_PER_PAGE,
} from "@/features/analytics/shared/dataroom/params/limits.ts";
import { readPageParams } from "@/features/content";
import { ApiError } from "@/lib/api/errors";
import { readJsonList } from "@/lib/api/queryParams";
import { parseAnalyticsUrlBound } from "@/lib/localization/analyticsRangeUrl";
import {
  addCalendarDays,
  dayStartUtc,
  nextMidnightUtc,
} from "@/lib/localization/calendarDay";
import { zonedDateKey } from "@/lib/localization/tz";
import { rangeInZone } from "@/lib/localization/zonedRange";
import { isUuid } from "@/lib/utils/isUuid";

function uuidParam(value: string | null): string | undefined {
  const trimmed = safeTrimOrUndefined(value);
  return trimmed && isUuid(trimmed) ? trimmed : undefined;
}

export type AnalyticsDateRange = {
  startDate?: Date | undefined;
  endDate?: Date | undefined;
};

export type AnalyticsPagingOptions = {
  page: number;
  perPage: number;
  cursor?: string | undefined;
};

function parseBound(
  raw: string,
  timeZone: string,
  role: "start" | "end",
  label: string,
): Date {
  const parsed = parseAnalyticsUrlBound(raw, timeZone, role);
  if (!parsed) {
    throw new ApiError({ code: "bad_request", message: `Invalid ${label}` });
  }
  return parsed;
}

function parseDateParam(
  searchParams: URLSearchParams,
  key: string,
  label: string,
  timeZone: string,
  role: "start" | "end",
): Date | undefined {
  const raw = searchParams.get(key)?.trim();
  if (!raw) return undefined;
  return parseBound(raw, timeZone, role, label);
}

export function parseAnalyticsDateRange(
  searchParams: URLSearchParams,
  timeZone: string,
  keys: { start?: string | undefined; end?: string | undefined } = {},
): AnalyticsDateRange {
  const startKey = keys.start ?? "startDate";
  const endKey = keys.end ?? "endDate";

  const startDate = parseDateParam(
    searchParams,
    startKey,
    startKey,
    timeZone,
    "start",
  );
  const endDate = parseDateParam(searchParams, endKey, endKey, timeZone, "end");

  // Half-open range: start == end covers nothing, so reject it like an
  // inverted range instead of serving a meaningless empty page.
  if (startDate && endDate && startDate >= endDate) {
    throw new ApiError({
      code: "bad_request",
      message: `${startKey} must be before ${endKey}`,
    });
  }

  return { startDate, endDate };
}

export function readAnalyticsPagingParams(
  searchParams: URLSearchParams,
): AnalyticsPagingOptions {
  const { page, perPage } = readPageParams(searchParams, {
    defaultPerPage: ANALYTICS_DEFAULT_PER_PAGE,
    maxPerPage: ANALYTICS_MAX_PER_PAGE,
  });
  const cursor = searchParams.get("cursor")?.trim() || undefined;
  return { page, perPage, cursor };
}

export type RoomFilterOptionOptions = Required<AnalyticsDateRange> & {
  groupId?: string | undefined;
  linkId?: string | undefined;
  verifiedOnly: boolean;
  search?: string | undefined;
  /** Selected filter values that must survive the search cap. */
  include?: string[] | undefined;
};

/** Shared by the recent-visit viewer picker and the audit-viewer target picker. */
export function readRoomFilterOptionParams(
  searchParams: URLSearchParams,
  timeZone: string,
): RoomFilterOptionOptions {
  const { startDate, endDate } = resolveAnalyticsDateRange(
    searchParams,
    timeZone,
  );
  return {
    startDate,
    endDate,
    groupId: uuidParam(searchParams.get("groupId")),
    linkId: uuidParam(searchParams.get("linkId")),
    verifiedOnly: searchParams.get("verifiedOnly") === "true",
    search: safeTrimOrUndefined(searchParams.get("search")),
    include: readJsonList(searchParams, "include"),
  };
}

function sevenDaysBeforeInZone(endExclusive: Date, timeZone: string): Date {
  // Exclusive end covers 7 calendar days ending the day before it.
  const lastCoveredDay = zonedDateKey(
    new Date(endExclusive.getTime() - 1),
    timeZone,
  );
  return dayStartUtc(addCalendarDays(lastCoveredDay, -6), timeZone);
}

export function resolveAnalyticsDateRange(
  searchParams: URLSearchParams,
  timeZone: string,
  keys: { start?: string | undefined; end?: string | undefined } = {},
  now: Date = new Date(),
): Required<AnalyticsDateRange> {
  const parsed = parseAnalyticsDateRange(searchParams, timeZone, keys);
  const startKey = keys.start ?? "startDate";
  const endKey = keys.end ?? "endDate";

  let resolved: Required<AnalyticsDateRange>;
  if (parsed.startDate && parsed.endDate) {
    resolved = { startDate: parsed.startDate, endDate: parsed.endDate };
  } else if (parsed.startDate && !parsed.endDate) {
    resolved = {
      startDate: parsed.startDate,
      endDate: nextMidnightUtc(now, timeZone),
    };
  } else if (!parsed.startDate && parsed.endDate) {
    resolved = {
      startDate: sevenDaysBeforeInZone(parsed.endDate, timeZone),
      endDate: parsed.endDate,
    };
  } else {
    const range = rangeInZone("7d", timeZone, undefined, now);
    resolved = { startDate: range.start, endDate: range.end };
  }

  // One-sided bounds can invert after fallback: reject, don't serve empty.
  if (!resolved.startDate || !resolved.endDate) {
    throw new ApiError({
      code: "bad_request",
      message: `${startKey} must be before ${endKey}`,
    });
  }
  if (resolved.startDate >= resolved.endDate) {
    throw new ApiError({
      code: "bad_request",
      message: `${startKey} must be before ${endKey}`,
    });
  }
  return resolved;
}

/** Exports default to every row when the range is absent; list endpoints keep their rolling 7-day default. */
export function resolveAnalyticsExportRange(
  searchParams: URLSearchParams,
  timeZone: string,
  keys: { start?: string | undefined; end?: string | undefined } = {},
): AnalyticsDateRange {
  const primary = parseAnalyticsDateRange(searchParams, timeZone, keys);
  // A caller reusing the list URL sends startDate/endDate: accept both pairs,
  // resolving each bound independently so a mixed pair drops nothing.
  const fallback = parseAnalyticsDateRange(searchParams, timeZone, {});
  const startDate = primary.startDate ?? fallback.startDate;
  const endDate = primary.endDate ?? fallback.endDate;
  if (!startDate && !endDate) return {};
  // Exports stay open-ended: never invent the list's rolling-week start.
  if (!startDate || !endDate) {
    return startDate ? { startDate } : { endDate };
  }
  if (startDate >= endDate) {
    throw new ApiError({
      code: "bad_request",
      message: "startDate must be before endDate",
    });
  }
  return { startDate, endDate };
}
