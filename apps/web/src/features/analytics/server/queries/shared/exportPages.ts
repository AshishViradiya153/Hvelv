/** One page of an export read: rows, the matching count when it was asked for,
 *  and the cursor that continues after the last served row. */
export type AnalyticsExportPage<T> = {
  items: T[];
  total: number;
  nextCursor?: string | undefined;
};

export type AnalyticsExportResult<T> = {
  items: T[];
  total: number;
  truncated: boolean;
};

/** The shared loop behind every analytics export: follow the keyset cursor to
 *  the row cap or the end, pinning the count from the first page. */
export async function collectExportPages<T>(args: {
  perPage: number;
  /** Already normalized by the caller (positive). */
  maxRows: number;
  fetchPage: (
    cursor: string | undefined,
    page: { first: boolean; perPage: number },
  ) => Promise<AnalyticsExportPage<T>>;
}): Promise<AnalyticsExportResult<T>> {
  const limit = Math.max(1, Math.floor(args.maxRows));
  const items: T[] = [];
  let cursor: string | undefined;
  let total = 0;
  let truncated = false;

  for (;;) {
    const page = await args.fetchPage(cursor, {
      first: cursor === undefined,
      perPage: args.perPage,
    });
    // Pin the count from the first page: later pages skip the count scan.
    if (cursor === undefined) total = page.total;
    items.push(...page.items);

    if (items.length >= limit) {
      truncated =
        items.length > limit || page.nextCursor !== undefined || total > limit;
      break;
    }
    if (page.nextCursor === undefined) {
      // A set that stopped short of its own count was never fully read.
      if (items.length < total) truncated = true;
      break;
    }
    if (page.nextCursor === cursor) {
      throw new Error("Export cursor did not advance");
    }
    cursor = page.nextCursor;
  }

  return { items: items.slice(0, limit), total, truncated };
}
