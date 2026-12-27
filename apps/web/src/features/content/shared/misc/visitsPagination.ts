import { boundedPageCount } from "@hvelv/shared/api/pagination";

export function pageCountFor(total: number, perPage: number): number {
  return boundedPageCount(Math.ceil(total / perPage), perPage);
}

/** A page read without a count has no honest total: omit it rather than
 *  reporting this page's row count as the matching count. */
export function visitsPageMeta(
  total: number | undefined,
  perPage: number,
): { total?: number | undefined; pageCount?: number | undefined } {
  return total === undefined
    ? {}
    : { total, pageCount: pageCountFor(total, perPage) };
}
