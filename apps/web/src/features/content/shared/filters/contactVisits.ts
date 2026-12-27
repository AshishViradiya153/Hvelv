import { z } from "zod";

import { MAX_PER_PAGE } from "@hvelv/shared/api/pagination";
import {
  clampListPage,
  clampListPerPage,
  parseTextFilterParam,
} from "@hvelv/shared/lib/listParams";

export const CONTACT_VISITS_PAGE_KEY = "contactVisitsPage";
export const CONTACT_VISITS_PER_PAGE_KEY = "contactVisitsPerPage";
export const CONTACT_VISITS_SORT_KEY = "contactVisitsSort";
export const CONTACT_NAME_FILTER_KEY = "contentName";

export const CONTACT_VISITS_PER_PAGE = 10;
export const CONTACT_VISITS_MAX_PER_PAGE = MAX_PER_PAGE;

export interface ContactVisitsListOptions {
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: string | undefined;
  contentName?: string | undefined;
  /** Viewed-at lower bound (inclusive). */
  since?: Date | undefined;
  /** Viewed-at upper bound (exclusive). */
  until?: Date | undefined;
  /** Keyset position from a previous page (default order only). */
  cursor?: string | undefined;
}

function clampContactVisitsPage(page: number | undefined): number {
  return clampListPage(page);
}

export function clampContactVisitsPerPage(perPage: number | undefined): number {
  return clampListPerPage(perPage, {
    defaultPerPage: CONTACT_VISITS_PER_PAGE,
    maxPerPage: CONTACT_VISITS_MAX_PER_PAGE,
  });
}

export const parseContentNameFilterParam = parseTextFilterParam;

/** ISO bound: absent/blank means unbounded, an unparseable value is a 400. */
const optionalDateParam = z.preprocess(
  (raw) => (typeof raw === "string" && raw.trim() ? raw : undefined),
  z.coerce.date().optional(),
);

export function parseContactVisitsParams(
  searchParams: URLSearchParams,
): Required<Pick<ContactVisitsListOptions, "page" | "perPage">> &
  Omit<ContactVisitsListOptions, "page" | "perPage"> {
  const page = clampContactVisitsPage(
    parseInt(searchParams.get("page") ?? "1", 10),
  );
  const perPage = clampContactVisitsPerPage(
    parseInt(
      searchParams.get("perPage") ?? String(CONTACT_VISITS_PER_PAGE),
      10,
    ),
  );
  const sort = searchParams.get("sort")?.trim() || undefined;
  const contentName = parseContentNameFilterParam(
    searchParams,
    CONTACT_NAME_FILTER_KEY,
  );
  const { since, until } = z
    .object({ since: optionalDateParam, until: optionalDateParam })
    .parse({
      since: searchParams.get("since"),
      until: searchParams.get("until"),
    });
  const cursor = searchParams.get("cursor")?.trim() || undefined;

  return { page, perPage, sort, contentName, since, until, cursor };
}
