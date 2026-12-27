import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  actorFromApiKey,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  cursorPageInfo,
  decodeCursor,
  encodeCursor,
  resolveCursorInput,
  splitPage,
} from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import {
  parseExpandQuery,
  parseFieldsQuery,
  projectFields,
} from "@/lib/api/expansion";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import {
  readRowVersion,
  VERSIONED,
  withRowVersion,
} from "@/lib/api/rowVersion";
import { actorScopeFields, buildCursorScope } from "@/lib/api/scopedCursor";
import { readJsonBody } from "@/lib/api/utils";

export const detailQuerySchema = z
  .object({
    expand: z
      .string()
      .max(300)
      .optional()
      .describe("Comma-separated relations to embed (allowlist per endpoint)."),
    fields: z
      .string()
      .max(1000)
      .optional()
      .describe(
        "Comma-separated field set; only these top-level keys are returned (sparse fieldset).",
      ),
  })
  .strict();

type VersionedTable = (typeof VERSIONED)[keyof typeof VERSIONED];

type Schema<Body> = { parse: (input: unknown) => Body };

const META_KEYS = new Set([
  "cursor",
  "before",
  "starting_after",
  "ending_before",
  "includeTotal",
  "order",
  "limit",
  "expand",
  "fields",
]);

function listScopeTag(
  resource: string,
  actor: ApiActor,
  query: Record<string, unknown>,
): string {
  const filters: Record<string, unknown> = actorScopeFields(actor);
  for (const [key, value] of Object.entries(query)) {
    if (
      META_KEYS.has(key) ||
      key === "organizationId" ||
      key === "organization"
    )
      continue;
    if (value === undefined || value === null) continue;
    filters[key] = value;
  }
  return buildCursorScope(resource, filters);
}

/** Embed expanded relation(s) into each entry (detail calls it with one). */
type ExpandEntries<E> = (
  actor: ApiActor,
  entries: E[],
  expandItems: readonly string[],
) => Promise<Array<Record<string, unknown>>>;

/** Dashboard session transport appends org locators; strict schemas must not see them. */
export function stripLocatorParams(
  params: Record<string, string | string[] | undefined>,
): Record<string, string | string[] | undefined> {
  const { organizationId: _org, slug: _slug, ...rest } = params;
  void _org;
  void _slug;
  return rest;
}

export async function getDetailV1<
  T,
  E extends Record<string, unknown>,
>(params: {
  request: NextRequest;
  context: ApiKeyContext;
  params: RouteParams;
  table: VersionedTable;
  notFoundMessage: string;
  find: (actor: ApiActor, id: string) => Promise<T | null | undefined>;
  toEntry: (row: T) => E;
  /** Allowlist for `?expand=` (Stripe-style). */
  expandable?: readonly string[] | undefined;
  /** Allowlist for sparse `?fields=`. */
  fieldsAllowed?: readonly string[] | undefined;
  expand?: ExpandEntries<E> | undefined;
}): Promise<NextResponse> {
  const id = routeParam(params.params, "id");
  const request = params.request;
  const query = detailQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const expandItems = parseExpandQuery(query.expand, params.expandable ?? []);
  const fieldsItems = parseFieldsQuery(
    query.fields,
    params.fieldsAllowed ?? [],
  );
  const rowVersion = await readRowVersion(
    params.table,
    id,
    params.context.organizationId,
  );
  const actor = actorFromApiKey(params.context);
  const row = await params.find(actor, id);
  if (!row) {
    throw new ApiError({ code: "not_found", message: params.notFoundMessage });
  }
  const entry = params.toEntry(row);
  const [expanded = entry]: Array<Record<string, unknown>> =
    expandItems.length > 0 && params.expand
      ? await params.expand(actor, [entry], expandItems)
      : [entry];
  return withRowVersion(
    NextResponse.json({ data: projectFields(expanded, fieldsItems) }),
    rowVersion,
  );
}

/** Cursor page; keyset order is fixed per list on an immutable key. */
export async function listV1<
  Query extends {
    limit: number;
    cursor?: string | undefined;
    before?: string | undefined;
    order?: string | undefined;
  },
  T,
  E extends Record<string, unknown>,
>(params: {
  request: NextRequest;
  context: ApiKeyContext;
  schema: Schema<Query>;
  sortKey: string;
  expandable?: readonly string[] | undefined;
  /** Allowlist for sparse `?fields=`. */
  fieldsAllowed?: readonly string[] | undefined;
  expand?: ExpandEntries<E> | undefined;
  list: (
    actor: ApiActor,
    query: Query,
    page: {
      take: number;
      after: { at: Date; id: string } | undefined;
      before: { at: Date; id: string } | undefined;
      order: "asc" | "desc";
    },
  ) => Promise<T[]>;
  /** Optional exact count, computed only when the client sends
   * `?includeTotal=true` (a COUNT per page is too costly to pay by default). */
  count?: ((actor: ApiActor, query: Query) => Promise<number>) | undefined;
  positionOf: (row: T) => { at: Date; id: string };
  toEntry: (row: T) => E;
}): Promise<NextResponse> {
  const query = params.schema.parse(
    stripLocatorParams(Object.fromEntries(params.request.nextUrl.searchParams)),
  ) as Query & {
    expand?: string | undefined;
    fields?: string | undefined;
    before?: string | undefined;
    order?: string | undefined;
  };
  const resolved = resolveCursorInput(query);
  if (resolved.cursor && resolved.before) {
    throw new ApiError({
      code: "bad_request",
      message: "`before` and `cursor` cannot be combined in one request.",
    });
  }
  if (
    query.order !== undefined &&
    query.order !== "asc" &&
    query.order !== "desc"
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "`order` must be `asc` or `desc`.",
    });
  }
  const order: "asc" | "desc" = query.order === "asc" ? "asc" : "desc";
  const back = Boolean(resolved.before);
  const actor = actorFromApiKey(params.context);
  const scopeTag = listScopeTag(params.sortKey, actor, query);
  const forwardKey = order === "asc" ? `${scopeTag}:asc` : scopeTag;
  const backKey = `${scopeTag}:${order}:back`;
  const expandItems = parseExpandQuery(query.expand, params.expandable ?? []);
  const fieldsItems = parseFieldsQuery(
    query.fields,
    params.fieldsAllowed ?? [],
  );
  const rows = await params.list(actor, query, {
    take: query.limit + 1,
    after: back ? undefined : decodeCursor(forwardKey, resolved.cursor, "date"),
    before: back ? decodeCursor(backKey, resolved.before, "date") : undefined,
    order: back ? (order === "asc" ? "desc" : "asc") : order,
  });
  const { served, hasMore } = splitPage(rows, query.limit);
  const ordered = back ? [...served].reverse() : served;
  const first = ordered[0];
  const last = ordered.at(-1);
  const entries = ordered.map(params.toEntry);
  const withExpand: Array<Record<string, unknown>> =
    expandItems.length > 0 && params.expand
      ? await params.expand(actor, entries, expandItems)
      : entries;
  const projected = withExpand.map((entry) =>
    projectFields(entry, fieldsItems),
  );
  const nextCursor =
    back || hasMore
      ? last
        ? encodeCursor(forwardKey, params.positionOf(last))
        : null
      : null;
  const prevCursor = back
    ? hasMore && first
      ? encodeCursor(backKey, params.positionOf(first))
      : null
    : resolved.cursor && first
      ? encodeCursor(backKey, params.positionOf(first))
      : null;
  const includeTotal = (query as { includeTotal?: boolean }).includeTotal;
  const totalCount =
    includeTotal && params.count ? await params.count(actor, query) : undefined;
  const response = NextResponse.json({
    data: projected,
    ...(totalCount !== undefined ? { totalCount } : {}),
    pagination: {
      nextCursor,
      prevCursor,
      // hasMore ≡ pageInfo.hasNextPage by construction (nextCursor !== null),
      // including on back pages where the splitPage flag alone disagrees.
      hasMore: nextCursor !== null,
      direction: back ? ("back" as const) : ("forward" as const),
    },
    pageInfo: cursorPageInfo(nextCursor, prevCursor),
  });
  // RFC 8288 navigation links for hypermedia clients; body cursors stay canonical.
  const linkParts: string[] = [];
  if (nextCursor) {
    const nextUrl = new URL(params.request.nextUrl);
    nextUrl.searchParams.delete("before");
    nextUrl.searchParams.delete("ending_before");
    nextUrl.searchParams.delete("starting_after");
    nextUrl.searchParams.set("cursor", nextCursor);
    linkParts.push(`<${nextUrl.toString()}>; rel="next"`);
  }
  if (prevCursor) {
    const prevUrl = new URL(params.request.nextUrl);
    prevUrl.searchParams.delete("cursor");
    prevUrl.searchParams.delete("starting_after");
    prevUrl.searchParams.delete("ending_before");
    prevUrl.searchParams.set("before", prevCursor);
    linkParts.push(`<${prevUrl.toString()}>; rel="prev"`);
  }
  if (linkParts.length > 0) response.headers.set("Link", linkParts.join(", "));
  return response;
}

export async function createV1<Body, T>(params: {
  request: NextRequest;
  schema: Schema<Body>;
  create: (body: Body) => Promise<T>;
  toEntry: (row: T) => unknown;
  location: (row: T) => string;
}): Promise<NextResponse> {
  const body = params.schema.parse(await readJsonBody(params.request));
  const row = await params.create(body);
  return NextResponse.json(
    { data: params.toEntry(row) },
    { status: 201, headers: { Location: params.location(row) } },
  );
}

/** Partial update; `VERSIONED` tables also honor If-Match rowVersion. */
export async function updateV1<Body, T>(params: {
  request: NextRequest;
  params: RouteParams;
  schema: Schema<Body>;
  notFoundMessage: string;
  update: (id: string, body: Body) => Promise<T | null | undefined>;
  toEntry: (row: T) => unknown;
}): Promise<NextResponse> {
  const id = routeParam(params.params, "id");
  const body = params.schema.parse(await readJsonBody(params.request));
  const row = await params.update(id, body);
  if (!row) {
    throw new ApiError({ code: "not_found", message: params.notFoundMessage });
  }
  return NextResponse.json({ data: params.toEntry(row) });
}

/** v1 deletes are hard deletes. */
export async function deleteV1(params: {
  request: NextRequest;
  params: RouteParams;
  notFoundMessage: string;
  remove: (id: string) => Promise<unknown>;
}): Promise<NextResponse> {
  const id = routeParam(params.params, "id");
  const result = await params.remove(id);
  if (!result) {
    throw new ApiError({ code: "not_found", message: params.notFoundMessage });
  }
  return new NextResponse(null, { status: 204 });
}
