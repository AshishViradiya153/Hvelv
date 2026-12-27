import "server-only";

import { boundedPageCount, type PageMeta } from "@hvelv/shared/api/pagination";
import { clampListPage } from "@hvelv/shared/lib/listParams";

import { nextVisitCursor, type VisitCursor } from "./visitCursor";

type VisitPage = PageMeta & {
  hasMore?: boolean | undefined;
  cursor?: VisitCursor | undefined;
};

/** One pagination contract for document and link visits. */
export function visitPagination(args: {
  page: number;
  perPage: number;
  total: number;
  rows: ReadonlyArray<{ viewedAt: Date; viewId: string }>;
  keyset?:
    { hasMore: boolean; cursor?: VisitCursor | undefined } | null | undefined;
  incremental?: boolean | undefined;
}): VisitPage {
  // Both branches report the same clamped page: a keyset request can still
  // carry a junk `page` from the URL, and `servedPage` must never be NaN.
  const servedPage = clampListPage(args.page);

  if (args.keyset) {
    const cursor = nextVisitCursor(args.rows, {
      hasMore: args.keyset.hasMore,
    });
    return {
      total: args.total,
      pageCount: boundedPageCount(
        Math.ceil(args.total / args.perPage),
        args.perPage,
      ),
      servedPage,
      ...(args.keyset.hasMore ? { hasMore: true } : {}),
      ...(cursor ? { cursor } : {}),
    };
  }

  if (args.incremental) {
    return { total: args.total, pageCount: 1, servedPage };
  }

  const offsetHasMore = servedPage * args.perPage < args.total;
  const cursor = nextVisitCursor(args.rows, { hasMore: offsetHasMore });
  return {
    total: args.total,
    pageCount: boundedPageCount(
      Math.ceil(args.total / args.perPage),
      args.perPage,
    ),
    servedPage,
    ...(offsetHasMore ? { hasMore: true } : {}),
    ...(cursor ? { cursor } : {}),
  };
}
