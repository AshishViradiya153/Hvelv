import { z } from "zod";

export const DEFAULT_PAGE = 1;
const DEFAULT_PER_PAGE = 25;

export const MAX_PER_PAGE = 100;

const DEFAULT_CURSOR_LIMIT = 25;
const MAX_CURSOR_LIMIT = 100;

/** Query fields every cursor list accepts (v1 contract). */
export const cursorQuerySchema = z.strictObject({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_CURSOR_LIMIT)
    .default(DEFAULT_CURSOR_LIMIT)
    .describe(`Items per page, 1-${MAX_CURSOR_LIMIT}.`),
  cursor: z
    .string()
    .min(1)
    .max(512)
    .optional()
    .describe("`pagination.nextCursor` from the previous page."),
  starting_after: z
    .string()
    .min(1)
    .max(512)
    .optional()
    .describe(
      "Alias for `cursor` (Relay-style): `pageInfo.endCursor` of the previous page. Must not differ from `cursor` when both are sent.",
    ),
  ending_before: z
    .string()
    .min(1)
    .max(512)
    .optional()
    .describe(
      "Alias for `before`: `pageInfo.startCursor` of the current page. Must not differ from `before` when both are sent.",
    ),
  before: z
    .string()
    .min(1)
    .max(512)
    .optional()
    .describe(
      "`pagination.prevCursor` from the next page; returns the immediately preceding page. Only lists advertising backward pagination accept it — others answer 400.",
    ),
  includeTotal: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional()
    .describe(
      "When `true` and the endpoint supports it, the response adds `totalCount`. Cursor lists do not compute a count by default (it costs a second scan per page).",
    ),
});

/** Query fields every offset list accepts (v1 contract). */
export const offsetPageQueryFields = {
  page: z.coerce
    .number()
    .int()
    .min(1)
    .optional()
    .describe("1-based page number (offset lists)."),
  perPage: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Items per page, 1-100."),
};

export const expandParamSchema = z
  .string()
  .max(300)
  .optional()
  .describe(
    "Comma-separated relations to embed inline (Stripe-style `expand`), allowlist-validated per endpoint.",
  );

export const fieldsParamSchema = z
  .string()
  .max(1000)
  .optional()
  .describe(
    "Comma-separated field set; only these top-level keys are returned (sparse fieldset).",
  );

/** List filter flags: `true`/`false` strings, defaulting to false. */
export const booleanQuery = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

/** Standard v1 list tail (expand/fields/order/before) over the cursor base. */
export function extendCursorQuery<Extra extends z.ZodRawShape>(extra: Extra) {
  return cursorQuerySchema
    .extend({
      ...extra,
      expand: expandParamSchema,
      fields: fieldsParamSchema,
      order: z
        .enum(["asc", "desc"])
        .optional()
        .describe("Creation order; default `desc` (newest first)."),
      before: z
        .string()
        .min(1)
        .max(512)
        .optional()
        .describe(
          "Cursor from a `direction: back` page; returns the immediately preceding page. Mutually exclusive with `cursor`.",
        ),
    })
    .strict();
}

export const PAGE_MAX_OFFSET = 10_000;

export type PageQuery = { page: number; perPage: number };

export type PageQueryInput = {
  page?: number | undefined;
  perPage?: number | undefined;
};

/** Pagination envelope fields every list surface serves. */
export type PageMeta = {
  total: number;
  pageCount: number;
  servedPage: number;
};

export type Page<T> = PageMeta & { items: T[] };

/** Per-surface page-size ceiling and offset ceiling. The offset wall defaults
 * to PAGE_MAX_OFFSET; bounded export reads may pass a larger one explicitly. */
export type BoundedPageOptions = {
  maxPerPage?: number | undefined;
  maxOffset?: number | undefined;
};

function effectiveMaxPerPage(options?: BoundedPageOptions): number {
  const max = options?.maxPerPage;
  return typeof max === "number" && Number.isFinite(max)
    ? Math.min(PAGE_MAX_OFFSET, Math.max(1, Math.floor(max)))
    : MAX_PER_PAGE;
}

function effectiveMaxOffset(options?: BoundedPageOptions): number {
  const max = options?.maxOffset;
  return typeof max === "number" && Number.isFinite(max)
    ? Math.max(0, Math.floor(max))
    : PAGE_MAX_OFFSET;
}

function pageNumber(value: number): number {
  return Number.isFinite(value) ? Math.max(1, Math.floor(value)) : DEFAULT_PAGE;
}

function pageSize(value: number, options?: BoundedPageOptions): number {
  const max = effectiveMaxPerPage(options);
  return Number.isFinite(value)
    ? Math.min(max, Math.max(1, Math.floor(value)))
    : Math.min(DEFAULT_PER_PAGE, max);
}

export function maxPage(perPage: number, options?: BoundedPageOptions): number {
  // A page starting exactly at the wall (offset === maxOffset) is
  // servable (empty at the boundary), so the last legal page is
  // floor(wall / size) + 1.
  return (
    Math.floor(effectiveMaxOffset(options) / pageSize(perPage, options)) + 1
  );
}

export function boundedPage(
  page: number,
  perPage: number,
  options?: BoundedPageOptions,
): { page: number; perPage: number; offset: number; maxPage: number } {
  const size = pageSize(perPage, options);
  const limit = maxPage(size, options);
  const servedPage = Math.min(pageNumber(page), limit);
  return {
    page: servedPage,
    perPage: size,
    offset: (servedPage - 1) * size,
    maxPage: limit,
  };
}

export function boundedPageCount(
  pageCount: number,
  perPage: number,
  options?: BoundedPageOptions,
): number {
  const pages = Number.isFinite(pageCount)
    ? Math.max(1, Math.ceil(pageCount))
    : 1;
  return Math.min(pages, maxPage(perPage, options));
}

export function resolvePageQuery(
  query: PageQueryInput = {},
  options?: BoundedPageOptions,
): PageQuery {
  const window = boundedPage(
    query.page ?? DEFAULT_PAGE,
    query.perPage ?? DEFAULT_PER_PAGE,
    options,
  );
  return { page: window.page, perPage: window.perPage };
}

export function optionalPageQuery(
  query?: PageQueryInput,
  options?: BoundedPageOptions,
): PageQuery | undefined {
  if (query?.page === undefined && query?.perPage === undefined) {
    return undefined;
  }
  return resolvePageQuery(query, options);
}
