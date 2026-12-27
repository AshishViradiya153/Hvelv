import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  isoDateQuery,
  optionalDate,
  toRoomOverview,
  verifiedOnlyQuery,
} from "@/features/analytics/server/api-v1/schema";
import { v1ToDashboardRequest } from "@/features/analytics/server/api-v1/sessionParams";
import { getRoomOverview } from "@/features/analytics/server/service/analytics.service";
import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { stripLocatorParams } from "@/lib/api/v1Resource";
import { AUDIT_VIEWER_VERIFIED } from "@/lib/constants/tableQueryKeys";

export const roomOverviewQuerySchema = z
  .object({
    start: isoDateQuery,
    end: isoDateQuery,
    groupId: z.string().min(1).max(100).optional(),
    verifiedOnly: verifiedOnlyQuery,
  })
  .strict();

export async function getRoomOverviewV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const dataroomId = routeParam(params, "id");
  if (context.transport === "session") {
    const { getRoomOverviewCore } =
      await import("@/lib/api/handlers/datarooms/[id]/analytics/overview/handlers");
    const overview = await getRoomOverviewCore(
      v1ToDashboardRequest(request, {
        verifiedKey: AUDIT_VIEWER_VERIFIED,
        unboundedAnalyticsRange: true,
      }),
      {
        organizationTimezone: context.organization.timezone,
        actor: actorFromApiKey(context),
      },
      { id: dataroomId },
    );
    return NextResponse.json({ data: toRoomOverview(overview) });
  }
  const query = roomOverviewQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const startDate = optionalDate(query.start);
  const endDate = optionalDate(query.end);
  const overview = await getRoomOverview(actorFromApiKey(context), dataroomId, {
    startDate,
    endDate,
    groupId: query.groupId,
    verifiedOnly: query.verifiedOnly,
  });
  if (!overview) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }

  return NextResponse.json({ data: toRoomOverview(overview) });
}
