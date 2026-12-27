import "server-only";

import { ApiError } from "@/lib/api/errors";

/** Ids feed Tinybird `IN` lists, so a pathological scope must fail loudly; one ceiling for every producer. */
export const MAX_VIEW_ID_LIST = 50_000;

/** Fail loudly past the ceiling: silent truncation would report wrong totals. */
export function cappedViewIds(ids: string[], what: string): string[] {
  if (ids.length > MAX_VIEW_ID_LIST) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: `Too many views for this ${what}; narrow the date range or filters.`,
    });
  }
  return ids;
}
