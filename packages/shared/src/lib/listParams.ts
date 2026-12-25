import {
  boundedPage,
  boundedPageCount,
  type BoundedPageOptions,
} from "../api/pagination.js";
import { escapeLikePattern } from "./escapeLike.js";

export const OPTION_SEARCH_LIMIT = 50;
const OPTION_SEARCH_MAX_LENGTH = 100;
export const INCLUDE_IDS_CHUNK = 100;

export function containsLikePattern(value?: string | null): string | undefined {
  const term = normalizeOptionSearch(value);
  return term ? `%${escapeLikePattern(term)}%` : undefined;
}

export function normalizeOptionSearch(
  search?: string | null,
): string | undefined {
  const trimmed = typeof search === "string" ? search.trim() : "";
  if (!trimmed) return undefined;
  if (trimmed.length <= OPTION_SEARCH_MAX_LENGTH) return trimmed;
  const capped = trimmed.slice(0, OPTION_SEARCH_MAX_LENGTH);
  return /[\uD800-\uDBFF]$/.test(capped) ? capped.slice(0, -1) : capped;
}

export function chunkList<T>(items: T[], size: number): T[][] {
  if (!Number.isInteger(size) || size <= 0) {
    throw new RangeError("chunkList size must be a positive finite integer");
  }
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function clampListPage(page: number | undefined): number {
  const raw = page ?? 1;
  return Number.isFinite(raw) ? Math.max(1, Math.floor(raw)) : 1;
}

export function clampListPerPage(
  perPage: number | undefined,
  options: { defaultPerPage: number; maxPerPage: number },
): number {
  const raw = perPage ?? options.defaultPerPage;
  if (!Number.isFinite(raw)) return options.defaultPerPage;
  return Math.max(1, Math.min(options.maxPerPage, Math.floor(raw)));
}

/** Parse+clamp `page`/`perPage` search params in one call. Missing,
 * zero, or non-numeric values fall back to page 1 / `defaultPerPage`
 * (matching the historical `Number(...) || default` idiom at call sites). */
export function pageParamsFromSearch(
  searchParams: URLSearchParams,
  options: {
    pageKey?: string | undefined;
    perPageKey?: string | undefined;
    defaultPerPage: number;
    maxPerPage: number;
  },
): { page: number; perPage: number } {
  const pageRaw =
    Number(searchParams.get(options.pageKey ?? "page")) || undefined;
  const perPageRaw =
    Number(searchParams.get(options.perPageKey ?? "perPage")) || undefined;
  return {
    page: clampListPage(pageRaw),
    perPage: clampListPerPage(perPageRaw, options),
  };
}

export function paginateList<T>(
  items: T[],
  page: number,
  perPage: number,
  options?: BoundedPageOptions,
): { items: T[]; total: number; pageCount: number } {
  const total = items.length;
  // Slice and page-count both use the clamped window size: mixing the raw
  // perPage (up to 500) with the clamped offset (100) makes pages overlap.
  const window = boundedPage(page, perPage, options);
  const pageCount =
    total === 0
      ? 1
      : boundedPageCount(
          Math.ceil(total / window.perPage),
          window.perPage,
          options,
        );
  return {
    items: items.slice(window.offset, window.offset + window.perPage),
    total,
    pageCount,
  };
}

export function parseTextFilterParam(
  searchParams: URLSearchParams,
  key: string,
): string | undefined {
  const raw = searchParams.get(key);
  const value = typeof raw === "string" ? raw.trim() : "";
  return value || undefined;
}

const MULTI_SELECT_MAX = 20;

export function multiSelectFilter(
  searchParams: URLSearchParams,
  key: string,
): string[] | undefined {
  const all = searchParams.getAll(key);
  if (all.length > 0) {
    const values: string[] = [];
    for (const value of all) {
      if (typeof value !== "string") continue;
      for (const part of value.split(",")) {
        const trimmed = typeof part === "string" ? part.trim() : "";
        if (trimmed) values.push(trimmed);
        if (values.length >= MULTI_SELECT_MAX) break;
      }
      if (values.length >= MULTI_SELECT_MAX) break;
    }
    return values.length > 0 ? values : undefined;
  }
  return undefined;
}

export function multiSelectEnum(
  searchParams: URLSearchParams,
  key: string,
  allowed: readonly string[],
): string[] | undefined {
  const values = multiSelectFilter(searchParams, key);
  if (!values) return undefined;
  const allowedSet = new Set(allowed);
  const filtered = values.filter((value) => allowedSet.has(value));
  return filtered.length > 0 ? filtered : undefined;
}

export function filterItemsByNameContains<T>(
  items: T[],
  getName: (item: T) => string,
  query: string | undefined,
): T[] {
  const trimmed = typeof query === "string" ? query.trim() : "";
  if (!trimmed) return items;
  const lower = trimmed.toLowerCase();
  return items.filter((item) => getName(item).toLowerCase().includes(lower));
}

export { escapeLikePattern };
