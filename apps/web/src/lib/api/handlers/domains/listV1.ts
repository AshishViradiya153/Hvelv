import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  asc,
  count,
  db,
  desc,
  eq,
  fk,
  ilike,
  relatedCount,
  sql,
} from "@hvelv/db";
import { Domain, Link } from "@hvelv/db/schema";
import { boundedPage, boundedPageCount } from "@hvelv/shared/api/pagination";
import { escapeLikePattern } from "@hvelv/shared/lib/escapeLike";

import type { ApiActor } from "@/features/auth/server/api-key/actor";
import {
  cursorPageInfo,
  decodeCursor,
  encodeCursor,
  keysetCondition,
  resolveForwardCursorInput,
} from "@/lib/api/cursorPage";
import { transformDomain } from "@/lib/api/customDomains/transformDomain";
import { actorScopeFields, buildCursorScope } from "@/lib/api/scopedCursor";
import { stripLocatorParams } from "@/lib/api/v1Resource";
import { andAll } from "@/lib/db/sqlPredicates";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";

const domainsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().min(1).max(512).optional(),
  starting_after: z.string().min(1).max(512).optional(),
  ending_before: z.string().min(1).max(512).optional(),
  before: z.string().min(1).max(512).optional(),
  order: z.enum(["asc", "desc"]).optional(),
  search: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .transform((value) => value || undefined)
    .optional(),
  verified: z.enum(["true", "false"]).optional(),
  archived: z.enum(["true", "false"]).optional(),
});

/** Cursor list for v1 domains: createdAt order only. The dashboard keeps its offset handler. */
export async function listDomainsCursorV1(
  request: NextRequest,
  actor: ApiActor,
) {
  const query = domainsQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const search = query.search;
  const verifiedParam = query.verified;
  const archivedParam = query.archived;
  const order = query.order ?? "desc";
  const limit = query.limit;
  const sortKey = buildCursorScope("domains:v1", {
    ...actorScopeFields(actor),
    order,
    search: search ?? null,
    verified: verifiedParam ?? null,
    archived: archivedParam ?? null,
  });
  const cursorRaw = resolveForwardCursorInput(query);
  const cursor = decodeCursor(sortKey, cursorRaw, "date");

  const rows = await db.query.Domain.findMany({
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, actor.organizationId),
          ...(search ? [ilike(t.slug, `%${escapeLikePattern(search)}%`)] : []),
          ...(verifiedParam === "true" || verifiedParam === "false"
            ? [eq(t.verified, verifiedParam === "true")]
            : []),
          ...(archivedParam === "true" || archivedParam === "false"
            ? [eq(t.archived, archivedParam === "true")]
            : []),
          ...(cursor
            ? [keysetCondition(t.createdAt, t.id, cursor, order)]
            : []),
        ),
    },
    orderBy: (t) =>
      order === "asc"
        ? [asc(t.createdAt), asc(t.id)]
        : [desc(t.createdAt), desc(t.id)],
    limit: limit + 1,
    extras: {
      links: (t) => relatedCount(Link, sql`${fk(Link.domainId)} = ${t.id}`),
    },
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  const nextCursor =
    hasMore && last
      ? encodeCursor(sortKey, { at: last.createdAt, id: last.id })
      : null;
  return NextResponse.json({
    data: page.map((row) => {
      const { links: linksCount, ...domainRow } = row;
      return { ...transformDomain(domainRow), _count: { links: linksCount } };
    }),
    pagination: {
      nextCursor,
      prevCursor: null,
      hasMore,
      direction: "forward" as const,
    },
    pageInfo: cursorPageInfo(nextCursor, null),
  });
}

// Offset list for session transport: the dashboard table is page-numbered
// and its page/pageSize/sort params would strict-fail the cursor schema.

export async function listDomainsOffsetV1(
  request: NextRequest,
  actor: ApiActor,
) {
  const params = stripLocatorParams(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  const pageRaw = Number(params["page"]);
  const pageSizeRaw = Number(params["pageSize"] ?? params["perPage"]);
  const window = boundedPage(pageRaw, pageSizeRaw || 25);
  const searchRaw = params["search"];
  const search =
    typeof searchRaw === "string" && searchRaw.trim()
      ? searchRaw.trim()
      : undefined;
  const verifiedRaw = params["verified"];
  const verifiedParam =
    verifiedRaw === "true" || verifiedRaw === "false" ? verifiedRaw : undefined;
  const archivedRaw = params["archived"];
  const archivedParam =
    archivedRaw === "true" || archivedRaw === "false"
      ? archivedRaw === "true"
      : false;
  const sortRaw = params["sort"];
  const sortItems = tryParseColumnSortParam(
    typeof sortRaw === "string" ? sortRaw : undefined,
  );
  const sortItem = sortItems?.[0];

  const where = andAll(
    eq(Domain.organizationId, actor.organizationId),
    eq(Domain.archived, archivedParam),
    ...(search ? [ilike(Domain.slug, `%${escapeLikePattern(search)}%`)] : []),
    ...(verifiedParam ? [eq(Domain.verified, verifiedParam === "true")] : []),
  );

  const [totalRow, rows] = await Promise.all([
    db
      .select({ value: count() })
      .from(Domain)
      .where(where)
      .then((r) => r[0]?.value ?? 0),
    db.query.Domain.findMany({
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, actor.organizationId),
            eq(t.archived, archivedParam),
            ...(search
              ? [ilike(t.slug, `%${escapeLikePattern(search)}%`)]
              : []),
            ...(verifiedParam
              ? [eq(t.verified, verifiedParam === "true")]
              : []),
          ),
      },
      orderBy: (t) => {
        const linksCountSql = sql`(SELECT COUNT(*) FROM "Link" WHERE "Link"."domainId" = ${t.id})`;
        return sortItem?.id === "slug"
          ? sortItem.desc
            ? [desc(t.slug), desc(t.id)]
            : [asc(t.slug), asc(t.id)]
          : sortItem?.id === "verified"
            ? sortItem.desc
              ? [desc(t.verified), desc(t.id)]
              : [asc(t.verified), asc(t.id)]
            : sortItem?.id === "createdAt"
              ? sortItem.desc
                ? [desc(t.createdAt), desc(t.id)]
                : [asc(t.createdAt), asc(t.id)]
              : sortItem?.id === "links"
                ? sortItem.desc
                  ? [desc(linksCountSql), desc(t.id)]
                  : [asc(linksCountSql), asc(t.id)]
                : [desc(t.createdAt), desc(t.id)];
      },
      offset: window.offset,
      limit: window.perPage,
      extras: {
        links: (t) => relatedCount(Link, sql`${fk(Link.domainId)} = ${t.id}`),
      },
    }),
  ]);

  const total = Number(totalRow);
  return NextResponse.json({
    data: {
      domains: rows.map((row) => {
        const { links: linksCount, ...domainRow } = row;
        return {
          ...transformDomain(domainRow),
          _count: { links: linksCount },
        };
      }),
      pagination: {
        page: window.page,
        pageSize: window.perPage,
        total,
        totalPages: boundedPageCount(
          Math.ceil(total / window.perPage),
          window.perPage,
        ),
      },
    },
  });
}
