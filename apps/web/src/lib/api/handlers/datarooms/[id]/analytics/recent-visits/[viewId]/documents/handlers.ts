import {
  readAnalyticsPagingParams,
  resolveAnalyticsDateRange,
} from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { listRoomVisitDocs } from "@/features/analytics/server/service/analytics.service";

import "server-only";

import { NextRequest } from "next/server";

import { ApiError } from "@/lib/api/errors";
import type { RouteParams } from "@/lib/api/routeParams";
import { tzFromParams } from "@/lib/localization/apiTz";

interface VisitDocumentsParams extends RouteParams {
  id: string;
  viewId: string;
}

export async function listRoomVisitDocsCore(
  request: NextRequest,
  context: {
    organizationTimezone: string | null;
    actor: import("@/features/auth/server/api-key/actor").ApiActor;
  },
  params: VisitDocumentsParams,
) {
  const searchParams = request.nextUrl.searchParams;
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const { page, perPage, cursor } = readAnalyticsPagingParams(searchParams);
  const { startDate, endDate } = resolveAnalyticsDateRange(
    searchParams,
    timeZone,
  );

  const result = await listRoomVisitDocs(
    context.actor,
    params.id,
    params.viewId,
    { page, perPage, cursor, startDate, endDate },
  );
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }

  return result;
}
