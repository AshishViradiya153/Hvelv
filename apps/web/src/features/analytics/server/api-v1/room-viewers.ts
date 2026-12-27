import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { linkIdSchema } from "@hvelv/shared/lib/ids";

import {
  analyticsPage,
  isoDateQuery,
  optionalDate,
  toRoomViewer,
  verifiedOnlyQuery,
} from "@/features/analytics/server/api-v1/schema";
import { v1ToDashboardRequest } from "@/features/analytics/server/api-v1/sessionParams";
import { listRoomViewers } from "@/features/analytics/server/service/analytics.service";
import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { clientCacheHeaders } from "@/lib/api/clientCache";
import {
  cursorQuerySchema,
  resolveForwardCursorInput,
} from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { stripLocatorParams } from "@/lib/api/v1Resource";
import { AUDIT_VIEWER_VERIFIED } from "@/lib/constants/tableQueryKeys";

export const roomViewersQuerySchema = cursorQuerySchema
  .extend({
    start: isoDateQuery,
    end: isoDateQuery,
    groupId: z.string().min(1).max(100).optional(),
    linkId: linkIdSchema.optional(),
    verifiedOnly: verifiedOnlyQuery,
  })
  .strict();

export async function listRoomViewersV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const dataroomId = routeParam(params, "id");
  if (context.transport === "session") {
    const { listRoomViewersCore } =
      await import("@/lib/api/handlers/datarooms/[id]/analytics/viewers/handlers");
    const result = await listRoomViewersCore(
      v1ToDashboardRequest(request, {
        verifiedKey: AUDIT_VIEWER_VERIFIED,
        forwardOnly: true,
        unboundedAnalyticsRange: true,
      }),
      {
        organizationTimezone: context.organization.timezone,
        actor: actorFromApiKey(context),
      },
      { id: dataroomId },
    );
    const includeTotal =
      request.nextUrl.searchParams.get("includeTotal") === "true";
    return NextResponse.json(
      {
        ...analyticsPage(result.data.map(toRoomViewer), result.nextCursor),
        ...(includeTotal ? { totalCount: result.total } : {}),
      },
      { headers: clientCacheHeaders({ maxAgeSeconds: 60 }) },
    );
  }
  const query = roomViewersQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const cursorInput = resolveForwardCursorInput(query);
  const result = await listRoomViewers(actorFromApiKey(context), dataroomId, {
    page: 1,
    perPage: query.limit,
    startDate: optionalDate(query.start),
    endDate: optionalDate(query.end),
    groupId: query.groupId,
    linkId: query.linkId,
    verifiedOnly: query.verifiedOnly,
    includeTotal: query.includeTotal,
    ...(cursorInput ? { cursor: cursorInput } : {}),
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return NextResponse.json({
    ...analyticsPage(result.data.map(toRoomViewer), result.nextCursor),
    ...(query.includeTotal ? { totalCount: result.total } : {}),
  });
}
