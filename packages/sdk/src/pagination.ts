import { HvelvError } from "./errors.js";

export interface CursorPagePagination {
  nextCursor: string | null;
  prevCursor?: string | null;
  hasMore: boolean;
  direction?: "forward" | "back";
}

export interface CursorPageInfo {
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  startCursor: string | null;
  endCursor: string | null;
}

export interface CursorPageResponse<T> {
  data: T[];
  pagination: CursorPagePagination;
  pageInfo?: CursorPageInfo;
  totalCount?: number;
}

export interface PagePosition {
  cursor?: string;
  before?: string;
}

export type PageFetcher<T, Page extends CursorPageResponse<T>> = (
  position: PagePosition,
) => Promise<CursorPage<T, Page>>;

export interface PageQuery {
  cursor?: string | undefined;
  before?: string | undefined;
  starting_after?: string | undefined;
  ending_before?: string | undefined;
}

/** Replaces any cursor on `query` with the one the page wants next. */
export function withPagePosition<Query extends PageQuery>(
  query: Query | undefined,
  position: PagePosition,
): Query {
  const next: Record<string, unknown> = { ...(query ?? {}) };
  delete next["cursor"];
  delete next["before"];
  delete next["starting_after"];
  delete next["ending_before"];
  if (position.cursor !== undefined) next["cursor"] = position.cursor;
  if (position.before !== undefined) next["before"] = position.before;
  return next as Query;
}

function isCursorPageResponse(
  value: unknown,
): value is CursorPageResponse<unknown> {
  if (typeof value !== "object" || value === null) return false;
  if (!("data" in value) || !Array.isArray(value.data)) return false;
  if (!("pagination" in value)) return false;
  const pagination = value.pagination;
  return (
    typeof pagination === "object" &&
    pagination !== null &&
    "hasMore" in pagination &&
    typeof pagination.hasMore === "boolean"
  );
}

/** One cursor page plus auto-pagination in the page's traversal direction. */
export class CursorPage<
  T,
  Page extends CursorPageResponse<T>,
> implements AsyncIterable<T> {
  readonly raw: Page;
  private readonly fetchPage: PageFetcher<T, Page> | undefined;

  constructor(raw: Page, fetchPage?: PageFetcher<T, Page>) {
    if (!isCursorPageResponse(raw)) {
      throw new HvelvError("Malformed cursor page response.");
    }
    this.raw = raw;
    this.fetchPage = fetchPage;
  }

  get data(): T[] {
    return this.raw.data;
  }

  get pagination(): Page["pagination"] {
    return this.raw.pagination;
  }

  get pageInfo(): CursorPageInfo | undefined {
    return this.raw.pageInfo;
  }

  get totalCount(): number | undefined {
    return this.raw.totalCount;
  }

  get hasMore(): boolean {
    const direction = this.raw.pagination.direction ?? "forward";
    const cursor =
      direction === "back"
        ? this.raw.pagination.prevCursor
        : this.raw.pagination.nextCursor;
    return this.raw.pagination.hasMore && Boolean(cursor);
  }

  async nextPage(): Promise<CursorPage<T, Page> | null> {
    if (!this.hasMore || !this.fetchPage) return null;
    const direction = this.raw.pagination.direction ?? "forward";
    const cursor =
      direction === "back"
        ? this.raw.pagination.prevCursor
        : this.raw.pagination.nextCursor;
    if (!cursor) return null;
    return this.fetchPage(
      direction === "back" ? { before: cursor } : { cursor },
    );
  }

  [Symbol.asyncIterator](): AsyncGenerator<T, void, undefined> {
    return iteratePages(this);
  }
}

async function* iteratePages<T, Page extends CursorPageResponse<T>>(
  first: CursorPage<T, Page>,
): AsyncGenerator<T, void, undefined> {
  const seen = new Set<string>();
  let page: CursorPage<T, Page> | null = first;
  while (page) {
    yield* page.data;
    const direction = page.pagination.direction ?? "forward";
    const cursor =
      direction === "back"
        ? page.pagination.prevCursor
        : page.pagination.nextCursor;
    if (cursor) {
      const key = `${direction}:${cursor}`;
      if (seen.has(key)) {
        throw new HvelvError("Cursor pagination repeated a page.");
      }
      seen.add(key);
    }
    page = await page.nextPage();
  }
}
