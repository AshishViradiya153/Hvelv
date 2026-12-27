import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { maxPage } from "@hvelv/shared/api/pagination";

import {
  analyticsPage,
  isoDateQuery,
  optionalDate,
  toMostVisitedDocument,
  toMostVisitedTotals,
} from "@/features/analytics/server/api-v1/schema";
import { v1ToDashboardRequest } from "@/features/analytics/server/api-v1/sessionParams";
import { listMostVisited } from "@/features/analytics/server/service/analytics.service";
import { ANALYTICS_DEFAULT_PER_PAGE } from "@/features/analytics/shared/dataroom/params/limits.ts";
import { mostVisitedParams } from "@/features/analytics/shared/dataroom/reads/analytics.ts";
import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import {
  cursorQuerySchema,
  decodeCursor,
  encodeCursor,
  resolveCursorInput,
} from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { expandMostVisitedDocEmbeds } from "@/lib/api/expandEmbeds";
import {
  expandParamSchema,
  fieldsParamSchema,
  parseExpandQuery,
  parseFieldsQuery,
  projectFields,
} from "@/lib/api/expansion";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { stripLocatorParams } from "@/lib/api/v1Resource";
import { AUDIT_VIEWER_VERIFIED } from "@/lib/constants/tableQueryKeys";

export const roomMostVisitedQuerySchema = cursorQuerySchema
  .extend({
    start: isoDateQuery,
    end: isoDateQuery,
    groupId: z.string().min(1).max(100).optional(),
    sortId: z
      .enum([
        "document",
        "views",
        "visitors",
        "downloads",
        "timeSpent",
        "lastViewed",
      ])
      .optional()
      .default("views"),
    sortDesc: z
      .enum(["true", "false"])
      .optional()
      .default("true")
      .transform((value) => value === "true"),
    documentName: z.string().min(1).max(200).optional(),
    expand: expandParamSchema,
    fields: fieldsParamSchema,
  })
  .strict();

function mostVisitedCursorKey(
  dataroomId: string,
  organizationId: string,
  query: {
    sortId: string;
    sortDesc: boolean;
    limit: number;
    start?: string | undefined;
    end?: string | undefined;
    groupId?: string | undefined;
    documentName?: string | undefined;
  },
): string {
  const order = `${query.sortId}:${query.sortDesc ? "desc" : "asc"}`;
  // JSON keeps the tuple unambiguous: filter values may themselves contain "|".
  const filters = JSON.stringify([
    query.start ?? "",
    query.end ?? "",
    query.groupId ?? "",
    query.documentName ?? "",
  ]);
  // limit is part of the scope: the cursor encodes a page number, so
  // changing page size mid-walk must not reinterpret old positions.
  return `most-visited:v4:${organizationId}:${dataroomId}:limit=${query.limit}:${order}:${filters}`;
}

const MOST_VISITED_FIELDS = [
  "documentId",
  "documentName",
  "documentType",
  "documentContentType",
  "views",
  "visitors",
  "downloads",
  "timeSpentTotal",
  "timeSpentAverage",
  "lastViewed",
  "document",
] as const;

function parseMostVisitedPage(
  position: { at: number; id: string } | undefined,
  perPage: number,
): number {
  // Cursors mint whole pages; clamping a forged one would replay it forever.
  const page = position?.at ?? 1;
  if (!Number.isInteger(page) || page < 1 || page > maxPage(perPage)) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  return page;
}

function resolveMostVisitedCursorInput(input: {
  cursor?: string | undefined;
  before?: string | undefined;
  starting_after?: string | undefined;
  ending_before?: string | undefined;
}): { cursor?: string | undefined; before?: string | undefined } {
  const resolved = resolveCursorInput(input);
  if (resolved.cursor && resolved.before) {
    throw new ApiError({
      code: "bad_request",
      message: "`cursor` and `before` must not be combined",
    });
  }
  return resolved;
}

function pageFromCursorInput(
  cursorKey: string,
  perPage: number,
  resolved: { cursor?: string | undefined; before?: string | undefined },
  fallbackPage: number,
): number {
  const input = resolved.cursor ?? resolved.before;
  return input
    ? parseMostVisitedPage(decodeCursor(cursorKey, input, "number"), perPage)
    : fallbackPage;
}

export async function roomMostVisitedV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const dataroomId = routeParam(params, "id");
  if (context.transport === "session") {
    const { listMostVisitedCore } =
      await import("@/lib/api/handlers/datarooms/[id]/analytics/most-visited-documents/handlers");
    const dashRequest = v1ToDashboardRequest(request, {
      verifiedKey: AUDIT_VIEWER_VERIFIED,
      unboundedAnalyticsRange: true,
    });
    const rawParams = request.nextUrl.searchParams;
    const resolved = resolveMostVisitedCursorInput({
      cursor: rawParams.get("cursor") ?? undefined,
      before: rawParams.get("before") ?? undefined,
      starting_after: rawParams.get("starting_after") ?? undefined,
      ending_before: rawParams.get("ending_before") ?? undefined,
    });
    const searchParams = dashRequest.nextUrl.searchParams;
    const {
      page: rawPage,
      perPage: rawPerPage,
      sortId,
      sortDesc,
    } = mostVisitedParams(searchParams);
    const perPage = rawPerPage ?? ANALYTICS_DEFAULT_PER_PAGE;
    const cursorKey = mostVisitedCursorKey(dataroomId, context.organizationId, {
      sortId: sortId ?? "views",
      sortDesc: sortDesc ?? true,
      limit: perPage,
      start: rawParams.get("start") ?? undefined,
      end: rawParams.get("end") ?? undefined,
      groupId: searchParams.get("groupId") ?? undefined,
      documentName: rawParams.get("documentName") ?? undefined,
    });
    // Dashboard core pages by offset; decode v1 cursors into an offset first.
    const page = pageFromCursorInput(
      cursorKey,
      perPage,
      resolved,
      rawPage ?? 1,
    );
    searchParams.set("page", String(page));
    const actor = actorFromApiKey(context);
    const result = await listMostVisitedCore(
      dashRequest,
      {
        organizationTimezone: context.organization.timezone,
        actor,
      },
      { id: dataroomId },
    );
    const hasMore = page * perPage < result.total;
    const cursorId = "00000000-0000-0000-0000-000000000000";
    const expandItems = parseExpandQuery(rawParams.get("expand"), ["document"]);
    const fieldsItems = parseFieldsQuery(
      rawParams.get("fields"),
      MOST_VISITED_FIELDS,
    );
    let entries: Array<Record<string, unknown>> = result.documents.map(
      toMostVisitedDocument,
    );
    if (expandItems.length > 0) {
      entries = await expandMostVisitedDocEmbeds(actor, entries, expandItems);
    }
    entries = entries.map((entry) => projectFields(entry, fieldsItems));
    return NextResponse.json({
      ...analyticsPage(
        entries,
        hasMore && page < maxPage(perPage)
          ? encodeCursor(cursorKey, { at: page + 1, id: cursorId })
          : undefined,
        (resolved.cursor || resolved.before) && page > 1
          ? encodeCursor(cursorKey, { at: page - 1, id: cursorId })
          : undefined,
      ),
      totals: toMostVisitedTotals(result),
      ...(rawParams.get("includeTotal") === "true"
        ? { totalCount: result.total }
        : {}),
    });
  }
  const query = roomMostVisitedQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const resolved = resolveMostVisitedCursorInput(query);
  const cursorKey = mostVisitedCursorKey(
    dataroomId,
    actorFromApiKey(context).organizationId,
    query,
  );
  const actor = actorFromApiKey(context);
  const expandItems = parseExpandQuery(query.expand, ["document"]);
  const fieldsItems = parseFieldsQuery(query.fields, MOST_VISITED_FIELDS);
  const page = pageFromCursorInput(cursorKey, query.limit, resolved, 1);
  const result = await listMostVisited(actor, dataroomId, {
    page,
    perPage: query.limit,
    startDate: optionalDate(query.start),
    endDate: optionalDate(query.end),
    groupId: query.groupId,
    sortId: query.sortId,
    sortDesc: query.sortDesc,
    documentName: query.documentName,
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  const hasMore = page * query.limit < result.total;
  let entries: Array<Record<string, unknown>> = result.documents.map(
    toMostVisitedDocument,
  );
  if (expandItems.length > 0) {
    entries = await expandMostVisitedDocEmbeds(actor, entries, expandItems);
  }
  entries = entries.map((entry) => projectFields(entry, fieldsItems));
  return NextResponse.json({
    ...analyticsPage(
      entries,
      hasMore && page < maxPage(query.limit)
        ? encodeCursor(cursorKey, {
            at: page + 1,
            id: "00000000-0000-0000-0000-000000000000",
          })
        : undefined,
      // This list's cursor names a page position, so the previous page's
      // cursor is simply the position one page back.
      (resolved.cursor || resolved.before) && page > 1
        ? encodeCursor(cursorKey, {
            at: page - 1,
            id: "00000000-0000-0000-0000-000000000000",
          })
        : undefined,
    ),
    totals: toMostVisitedTotals(result),
    ...(query.includeTotal ? { totalCount: result.total } : {}),
  });
}
