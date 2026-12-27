"use client";

import type { ContentNodesPage } from "@/features/content/server/queries/shared/contentNodes";
import { fetcherSchema } from "@/lib/fetcher";
import {
  buildContentParams,
  toContentQueryString,
  type ContentListQuery,
} from "@/lib/query/contentListQuery";
import { contentNodesPageResponseSchema } from "@/lib/query/contentNodesSchema";
import {
  apiPersonalContentUrl,
  getApiRoomContentUrl,
} from "@/lib/utils/routes/apiRoutes";

export type FetchAllContentRowsArgs = {
  organizationSlug: string;
  dataroomId?: string | undefined;
  space?: "library" | "personal" | undefined;
  /** Current-view query (folder, filters, sort). Page/perPage are overridden. */
  baseQuery: ContentListQuery;
  signal?: AbortSignal | undefined;
};

/** Server-side per-page wall (packages/shared pagination MAX_PER_PAGE). */
const PAGE_SIZE = 100;
/** Bounded parallelism: enough to be fast, gentle on the API + rate limits. */
const PAGE_CONCURRENCY = 4;

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (!signal?.aborted) return;
  throw signal.reason instanceof Error
    ? signal.reason
    : new DOMException("Aborted", "AbortError");
}

/** Keyset position of a served row in the default order. */
type ContentCursor = { after: string; afterId: string };

function cursorFromRow(
  row: ContentNodesPage["items"][number],
  dataroomId: string | undefined,
): ContentCursor {
  return dataroomId
    ? // Rooms order by fractional position, library/personal by createdAt.
      { after: row.position, afterId: row.nodeId }
    : { after: row.createdAt.toISOString(), afterId: row.nodeId };
}

function pageUrl(
  args: FetchAllContentRowsArgs,
  page: number,
  cursor?: ContentCursor | undefined,
  knownTotal?: number | undefined,
): string {
  const query: ContentListQuery = {
    ...args.baseQuery,
    // A cursor always starts a fresh window; the page number is meaningless.
    page: cursor ? 1 : page,
    perPage: PAGE_SIZE,
    ...(cursor ? { after: cursor.after, afterId: cursor.afterId } : {}),
    ...(knownTotal !== undefined ? { knownTotal } : {}),
  };
  if (args.dataroomId) {
    return getApiRoomContentUrl(
      args.organizationSlug,
      args.dataroomId,
      buildContentParams(query),
    );
  }
  if (args.space === "personal") {
    return apiPersonalContentUrl(buildContentParams(query));
  }
  return `/api/v1/content?${toContentQueryString(query)}`;
}

const fetchPage = (
  url: string,
  signal?: AbortSignal,
): Promise<ContentNodesPage> =>
  fetcherSchema(
    url,
    contentNodesPageResponseSchema,
    signal ? { signal } : undefined,
  );

/** Fetch every page of the view, merged deduped by nodeId; `total` is page 1's server
 * total (reachable rows can be fewer past the server's page-offset wall). */
export async function fetchAllContentRows(
  args: FetchAllContentRowsArgs,
): Promise<{
  rows: ContentNodesPage["items"];
  total: number;
  reachableTotal: number;
}> {
  const signal = args.signal;

  throwIfAborted(signal);
  const first = await fetchPage(pageUrl(args, 1), signal);
  const total = first.total;
  const reachableTotal = first.reachableTotal ?? total;
  const pageCount = Math.max(1, first.pageCount);

  const byNodeId = new Map<string, ContentNodesPage["items"][number]>();
  for (const item of first.items) byNodeId.set(item.nodeId, item);
  const done = () => ({
    rows: [...byNodeId.values()],
    total,
    reachableTotal,
  });
  if (pageCount === 1) return done();

  // Default order: walk with a keyset cursor so each page costs O(perPage)
  // instead of an OFFSET scan, and reuse page 1's total instead of a COUNT
  // per page. Custom sorts keep the offset path (a cursor would not match).
  if (!args.baseQuery.sort) {
    const firstLast = first.items.at(-1);
    let cursor = firstLast ? cursorFromRow(firstLast, args.dataroomId) : null;
    while (cursor && byNodeId.size < reachableTotal) {
      throwIfAborted(signal);
      const page = await fetchPage(pageUrl(args, 1, cursor, total), signal);
      let sawNewRow = false;
      for (const item of page.items) {
        if (!byNodeId.has(item.nodeId)) sawNewRow = true;
        byNodeId.set(item.nodeId, item);
      }
      const last = page.items[page.items.length - 1];
      // No progress means the server ignored the cursor: stop, never spin.
      if (!sawNewRow || !last) break;
      cursor = cursorFromRow(last, args.dataroomId);
    }
    return done();
  }

  const remaining: number[] = [];
  for (let page = 2; page <= pageCount; page += 1) remaining.push(page);

  for (let i = 0; i < remaining.length; i += PAGE_CONCURRENCY) {
    throwIfAborted(signal);
    const batch = remaining.slice(i, i + PAGE_CONCURRENCY);
    const pages = await Promise.all(
      batch.map((page) => fetchPage(pageUrl(args, page), signal)),
    );
    let sawItems = false;
    for (const page of pages) {
      for (const item of page.items) {
        sawItems = true;
        byNodeId.set(item.nodeId, item);
      }
    }
    if (!sawItems) break;
  }

  return done();
}
