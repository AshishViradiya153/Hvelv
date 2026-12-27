/* @license Enterprise */

import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import {
  readAnalyticsPagingParams,
  resolveAnalyticsDateRange,
} from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { listRoomViewers } from "@/features/analytics/server/service/analytics.service";
import { readVerifiedOnly } from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest } from "next/server";

import { ApiError } from "@/lib/api/errors";
import { readJsonList } from "@/lib/api/queryParams";
import { AUDIT_VIEWER_VERIFIED } from "@/lib/constants/tableQueryKeys";
import { tzFromParams } from "@/lib/localization/apiTz";

type ViewersRoute = Record<string, string | string[]> & { id: string };

export async function listRoomViewersCore(
  request: NextRequest,
  context: {
    organizationTimezone: string | null;
    actor: import("@/features/auth/server/api-key/actor").ApiActor;
  },
  params: ViewersRoute,
) {
  const { searchParams } = new URL(request.url);
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const { page, perPage, cursor } = readAnalyticsPagingParams(searchParams);
  const { startDate, endDate } = resolveAnalyticsDateRange(
    searchParams,
    timeZone,
  );

  const result = await listRoomViewers(context.actor, params.id, {
    groupId: safeTrimOrUndefined(searchParams.get("groupId")),
    linkId: safeTrimOrUndefined(searchParams.get("linkId")),
    page,
    perPage,
    cursor,
    startDate,
    endDate,
    verifiedOnly: readVerifiedOnly(searchParams, AUDIT_VIEWER_VERIFIED),
    viewers: readJsonList(searchParams, "viewers"),
    targets: readJsonList(searchParams, "targets"),
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }

  void request;
  return result;
}
