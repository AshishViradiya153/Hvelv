/* eslint-disable lingui/no-unlocalized-strings -- internal invariant
   messages; exportQuery maps them to an ApiError before any user sees them */
/** Page loops shared by exports, pure so short pages, the offset wall and
 * runaway cursors are tested instead of hoped for. */

/** `total` is required on the first page; follow pages may omit an uncounted one. */
export type ExportPage<T> = { items: T[]; total?: number | undefined };

export type ExportCursorPage<T, C> = ExportPage<T> & {
  nextCursor?: C | undefined;
};

export type ExportPageResult<T> = {
  items: T[];
  truncated: boolean;
  total: number;
};

/** A source violated the paging contract (short/long page, wall, cursor). */
export class ExportPaginationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExportPaginationError";
  }
}

/** Mirror of @hvelv/shared/api/pagination PAGE_MAX_OFFSET; offset reads are clamped there. */
const EXPORT_OFFSET_WALL = 10_000;

function cap(maxRows: number): number {
  return Number.isFinite(maxRows)
    ? Math.max(1, Math.floor(maxRows))
    : EXPORT_OFFSET_WALL;
}

/** Offset pagination. The fetch MUST honor `perPage`: a short page with rows
 * remaining would skew offsets, so it throws instead of exporting a wrong file. */
export async function paginateExport<T>(args: {
  fetchPage: (page: number, perPage: number) => Promise<ExportPage<T>>;
  perPage: number;
  maxRows: number;
  maxOffset?: number | undefined;
}): Promise<ExportPageResult<T>> {
  const { fetchPage, perPage } = args;
  const limit = cap(args.maxRows);
  const wall = args.maxOffset ?? EXPORT_OFFSET_WALL;
  const items: T[] = [];
  let page = 1;
  let total = Number.POSITIVE_INFINITY;
  let truncated = false;

  while (items.length < limit) {
    const result = await fetchPage(page, perPage);
    // Pin the count from the first page: a total that shrinks mid-export
    // would otherwise end the loop early and call a wrong file complete.
    if (!Number.isFinite(total)) {
      if (result.total === undefined) {
        throw new ExportPaginationError(
          "Export pagination did not report a total",
        );
      }
      total = result.total;
    }
    if (result.items.length === 0) {
      // A source that stops early (e.g. an in-memory slice it capped) must
      // not be reported as a complete file.
      if (items.length < total) truncated = true;
      break;
    }
    // More than requested means the offset math no longer matches the data.
    if (result.items.length > perPage) {
      throw new ExportPaginationError(
        "Export pagination returned more rows than requested",
      );
    }

    const room = limit - items.length;
    if (result.items.length > room) {
      items.push(...result.items.slice(0, room));
      // We dropped rows here - unconditionally flag it, even if an earlier
      // count suggests the total is within the cap.
      truncated = true;
      break;
    }

    items.push(...result.items);
    if (items.length >= total) break;
    if (items.length >= limit) {
      truncated = total > limit;
      break;
    }
    if (result.items.length < perPage) {
      throw new ExportPaginationError(
        "Export pagination returned a short page before the end",
      );
    }
    // A page starting exactly at the wall is still servable (same rule as
    // maxPage); only beyond it would rows be re-served by the clamp.
    if (page * perPage > wall) {
      throw new ExportPaginationError("Export exceeds the pagination window");
    }
    page += 1;
  }

  return {
    items,
    truncated,
    total: Number.isFinite(total) ? total : items.length,
  };
}

/** Keyset pagination for exports; stops on the cap, an empty page or no cursor. */
export async function paginateExportCursor<T, C>(args: {
  fetchPage: (
    cursor: C | undefined,
    perPage: number,
  ) => Promise<ExportCursorPage<T, C>>;
  perPage: number;
  maxRows: number;
}): Promise<ExportPageResult<T>> {
  const { fetchPage, perPage } = args;
  const limit = cap(args.maxRows);
  const items: T[] = [];
  let cursor: C | undefined;
  let total = Number.POSITIVE_INFINITY;
  let truncated = false;

  while (items.length < limit) {
    const result = await fetchPage(cursor, perPage);
    // Pin the count from the first page (same reason as the offset loop).
    // Follow pages may omit it: an uncounted page has no honest total.
    if (!Number.isFinite(total)) {
      if (result.total === undefined) {
        throw new ExportPaginationError(
          "Export pagination did not report a total",
        );
      }
      total = result.total;
    }
    if (result.items.length === 0) {
      if (items.length < total) truncated = true;
      break;
    }
    if (result.items.length > perPage) {
      throw new ExportPaginationError(
        "Export pagination returned more rows than requested",
      );
    }

    const room = limit - items.length;
    if (result.items.length > room) {
      items.push(...result.items.slice(0, room));
      truncated = true;
      break;
    }

    items.push(...result.items);
    if (items.length >= limit) {
      truncated = total > limit || result.nextCursor !== undefined;
      break;
    }
    // A cursor can legally be 0 or "", so only undefined means the end.
    if (result.nextCursor === undefined) {
      if (items.length < total) truncated = true;
      break;
    }
    if (JSON.stringify(result.nextCursor) === JSON.stringify(cursor)) {
      throw new ExportPaginationError("Export cursor did not advance");
    }
    cursor = result.nextCursor;
  }

  return {
    items,
    truncated,
    total: Number.isFinite(total) ? total : items.length,
  };
}
