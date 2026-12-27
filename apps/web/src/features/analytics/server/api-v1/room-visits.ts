import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { linkIdSchema } from "@hvelv/shared/lib/ids";

import {
  analyticsPage,
  isoDateQuery,
  optionalDate,
  toRoomVisit,
  toRoomVisitsTotals,
  verifiedOnlyQuery,
} from "@/features/analytics/server/api-v1/schema";
import { listRoomVisits } from "@/features/analytics/server/service/analytics.service";
import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import {
  cursorQuerySchema,
  resolveForwardCursorInput,
} from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { stripLocatorParams } from "@/lib/api/v1Resource";

export const roomVisitsQuerySchema = cursorQuerySchema
  .extend({
    start: isoDateQuery.describe("ISO start of range."),
    end: isoDateQuery.describe("ISO end of range."),
    groupId: z.string().min(1).max(100).optional(),
    linkId: linkIdSchema.optional(),
    verifiedOnly: verifiedOnlyQuery,
  })
  .strict();

export async function listRoomVisitsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const dataroomId = routeParam(params, "id");
  const query = roomVisitsQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const cursorInput = resolveForwardCursorInput(query);
  const result = await listRoomVisits(actorFromApiKey(context), dataroomId, {
    page: 1,
    perPage: query.limit,
    startDate: optionalDate(query.start),
    endDate: optionalDate(query.end),
    groupId: query.groupId,
    linkId: query.linkId,
    verifiedOnly: query.verifiedOnly,
    ...(cursorInput ? { cursor: cursorInput } : {}),
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return NextResponse.json({
    ...analyticsPage(result.visits.map(toRoomVisit), result.nextCursor),
    totals: toRoomVisitsTotals(result),
  });
}
