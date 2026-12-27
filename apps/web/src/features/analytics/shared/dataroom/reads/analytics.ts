import { z } from "zod";

import {
  boundedPage,
  maxPage,
  type BoundedPageOptions,
} from "@hvelv/shared/api/pagination";
import {
  clampListPage,
  clampListPerPage,
  filterItemsByNameContains,
  multiSelectFilter,
  parseTextFilterParam,
} from "@hvelv/shared/lib/listParams";

import type { MostVisitedDocument } from "@/features/analytics/server/queries/visits/docs/mostVisited";
import {
  ANALYTICS_DEFAULT_PER_PAGE,
  ANALYTICS_MAX_PER_PAGE,
} from "@/features/analytics/shared/dataroom/params/limits.ts";
import { readVerifiedOnly } from "@/features/content";
import { parseStringArray } from "@/lib/utils/parseStringArray";

export const RECENT_VISITS_PAGE_KEY = "dataroomRecentVisitsPage";
export const RECENT_VISITS_PER_PAGE_KEY = "dataroomRecentVisitsPerPage";
export const RECENT_VISITS_SORT_KEY = "dataroomRecentVisitsSort";
export const RECENT_VISITS_VERIFIED_KEY = "drVo";
export const RECENT_VISITS_CURSOR_KEY = "drVc";

export const MOST_VISITED_PAGE_KEY = "dataroomMostVisitedDocumentsPage";
export const MOST_VISITED_PER_PAGE_KEY = "dataroomMostVisitedDocumentsPerPage";
export const MOST_VISITED_SORT_KEY = "dataroomMostVisitedDocumentsSort";
export const VISITED_NAME_KEY = "document";

export { ANALYTICS_DEFAULT_PER_PAGE } from "@/features/analytics/shared/dataroom/params/limits.ts";

export type RecentVisitsSortId =
  | "viewer"
  | "documentsVisited"
  | "downloads"
  | "uploads"
  | "firstVisited"
  | "lastVisited";

export type MostVisitedSortId =
  "document" | "views" | "visitors" | "downloads" | "timeSpent" | "lastViewed";

const recentVisitsSortIdSchema = z.enum([
  "viewer",
  "documentsVisited",
  "downloads",
  "uploads",
  "firstVisited",
  "lastVisited",
]);

const mostVisitedSortIdSchema = z.enum([
  "document",
  "views",
  "visitors",
  "downloads",
  "timeSpent",
  "lastViewed",
]);

export interface RecentVisitsListOptions {
  page?: number | undefined;
  perPage?: number | undefined;
  sortId?: RecentVisitsSortId | undefined;
  sortDesc?: boolean | undefined;
  viewers?: string[] | undefined;
  verifiedOnly?: boolean | undefined;
  cursor?: string | undefined;
}

export interface MostVisitedListOptions {
  page?: number | undefined;
  perPage?: number | undefined;
  sortId?: MostVisitedSortId | undefined;
  sortDesc?: boolean | undefined;
  documentName?: string | undefined;
}

export const ANALYTICS_PAGE_OPTIONS: BoundedPageOptions = {
  maxPerPage: ANALYTICS_MAX_PER_PAGE,
};

export function clampPerPage(
  perPage: number | undefined,
  options?: {
    defaultPerPage?: number | undefined;
    maxPerPage?: number | undefined;
  },
): number {
  return clampListPerPage(perPage, {
    defaultPerPage: options?.defaultPerPage ?? ANALYTICS_DEFAULT_PER_PAGE,
    maxPerPage: options?.maxPerPage ?? ANALYTICS_MAX_PER_PAGE,
  });
}

/** Analytics pages use the same offset wall, but keep their own (up to 500) size. */
export function analyticsMaxPage(perPage: number): number {
  return maxPage(clampPerPage(perPage), ANALYTICS_PAGE_OPTIONS);
}

export function listOffset(page: number, perPage: number): number {
  return boundedPage(page, clampPerPage(perPage), ANALYTICS_PAGE_OPTIONS)
    .offset;
}

export function sortMostVisited(
  documents: MostVisitedDocument[],
  sortId: MostVisitedSortId,
  desc: boolean,
): MostVisitedDocument[] {
  const direction = desc ? -1 : 1;
  const sign = (value: number) => (value === 0 ? 0 : value > 0 ? 1 : -1);

  return documents.toSorted((left, right) => {
    let order: number;

    if (sortId === "document") {
      order = sign(
        left.documentName.localeCompare(right.documentName, undefined, {
          sensitivity: "base",
        }),
      );
    } else if (sortId === "views") {
      order = sign(left.views - right.views);
    } else if (sortId === "visitors") {
      order = sign(left.visitors - right.visitors);
    } else if (sortId === "downloads") {
      order = sign(left.downloads - right.downloads);
    } else if (sortId === "timeSpent") {
      order = sign(left.timeSpentAverageMs - right.timeSpentAverageMs);
    } else {
      const leftTime = left.lastViewed ? left.lastViewed.getTime() : 0;
      const rightTime = right.lastViewed ? right.lastViewed.getTime() : 0;
      order = sign(leftTime - rightTime);
    }

    if (order !== 0) return direction * order;
    // Offset pagination and the page-number API cursor need a total order.
    return left.documentId < right.documentId
      ? -1
      : left.documentId > right.documentId
        ? 1
        : 0;
  });
}

export function filterMostVisitedByName(
  documents: MostVisitedDocument[],
  documentName: string | undefined,
): MostVisitedDocument[] {
  return filterItemsByNameContains(
    documents,
    (document) => document.documentName,
    documentName,
  );
}

function parseViewersJson(raw: string | null): string[] {
  const parsed = parseStringArray(raw);
  return parsed.ok ? parsed.values : [];
}

function parseViewers(
  searchParams: URLSearchParams,
  viewerParamKey = "viewer",
): string[] | undefined {
  const fromViewerKey = multiSelectFilter(searchParams, viewerParamKey);
  // A JSON array, not CSV: a viewer label may itself contain a comma.
  const fromJson = parseViewersJson(searchParams.get("viewers"));
  const merged = [...(fromViewerKey ?? []), ...fromJson];
  return merged.length > 0 ? merged : undefined;
}

export function recentVisitsParams(
  searchParams: URLSearchParams,
): RecentVisitsListOptions {
  const sortIdRaw = searchParams.get("sortId") ?? "lastVisited";
  const sortIdParsed = recentVisitsSortIdSchema.safeParse(sortIdRaw);
  const sortDescRaw = (searchParams.get("sortDesc") ?? "true")
    .toLowerCase()
    .trim();

  return {
    page: clampListPage(parseInt(searchParams.get("page") ?? "1", 10)),
    perPage: clampPerPage(
      parseInt(
        searchParams.get("perPage") ?? String(ANALYTICS_DEFAULT_PER_PAGE),
        10,
      ),
    ),
    sortId: sortIdParsed.success ? sortIdParsed.data : "lastVisited",
    sortDesc: sortDescRaw === "true" || sortDescRaw === "1",
    viewers: parseViewers(searchParams),
    verifiedOnly: readVerifiedOnly(searchParams, RECENT_VISITS_VERIFIED_KEY),
    cursor: searchParams.get("cursor")?.trim() || undefined,
  };
}

export function mostVisitedParams(
  searchParams: URLSearchParams,
): MostVisitedListOptions {
  const sortIdRaw = searchParams.get("sortId") ?? "views";
  const sortIdParsed = mostVisitedSortIdSchema.safeParse(sortIdRaw);
  const sortDescRaw = (searchParams.get("sortDesc") ?? "true")
    .toLowerCase()
    .trim();

  return {
    page: clampListPage(parseInt(searchParams.get("page") ?? "1", 10)),
    perPage: clampPerPage(
      parseInt(
        searchParams.get("perPage") ?? String(ANALYTICS_DEFAULT_PER_PAGE),
        10,
      ),
    ),
    sortId: sortIdParsed.success ? sortIdParsed.data : "views",
    sortDesc: sortDescRaw === "true" || sortDescRaw === "1",
    documentName:
      parseTextFilterParam(searchParams, "documentName") ??
      parseTextFilterParam(searchParams, VISITED_NAME_KEY),
  };
}
