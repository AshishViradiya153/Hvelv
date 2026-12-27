import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import {
  analyticsPage,
  isoDateQuery,
  optionalDate,
  toRoomVisitDoc,
} from "@/features/analytics/server/api-v1/schema";
import { v1ToDashboardRequest } from "@/features/analytics/server/api-v1/sessionParams";
import { listRoomVisitDocs } from "@/features/analytics/server/service/analytics.service";
import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import {
  cursorQuerySchema,
  resolveForwardCursorInput,
} from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { stripLocatorParams } from "@/lib/api/v1Resource";
import { AUDIT_VIEWER_VERIFIED } from "@/lib/constants/tableQueryKeys";

export const roomVisitDocsQuerySchema = cursorQuerySchema
  .extend({
    start: isoDateQuery,
    end: isoDateQuery,
  })
  .strict();

export async function listRoomVisitDocsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const dataroomId = routeParam(params, "id");
  const viewId = routeParam(params, "viewId");
  if (context.transport === "session") {
    const { listRoomVisitDocsCore } =
      await import("@/lib/api/handlers/datarooms/[id]/analytics/recent-visits/[viewId]/documents/handlers");
    return NextResponse.json(
      await listRoomVisitDocsCore(
        v1ToDashboardRequest(request, {
          verifiedKey: AUDIT_VIEWER_VERIFIED,
          forwardOnly: true,
          unboundedAnalyticsRange: true,
        }),
        {
          organizationTimezone: context.organization.timezone,
          actor: actorFromApiKey(context),
        },
        { id: dataroomId, viewId },
      ),
    );
  }
  const query = roomVisitDocsQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const cursorInput = resolveForwardCursorInput(query);
  const result = await listRoomVisitDocs(
    actorFromApiKey(context),
    dataroomId,
    viewId,
    {
      page: 1,
      perPage: query.limit,
      startDate: optionalDate(query.start),
      endDate: optionalDate(query.end),
      ...(cursorInput ? { cursor: cursorInput } : {}),
    },
  );
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return NextResponse.json(
    analyticsPage(result.visits.map(toRoomVisitDoc), result.nextCursor),
  );
}
