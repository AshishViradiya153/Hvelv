import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import { resolveAnalyticsDateRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { getRoomOverview } from "@/features/analytics/server/service/analytics.service";

import "server-only";

import { NextRequest } from "next/server";

import { readVerifiedOnly } from "@/features/content/shared/tables/params/tableParams";
import { ApiError } from "@/lib/api/errors";
import { AUDIT_VIEWER_VERIFIED } from "@/lib/constants/tableQueryKeys";
import { tzFromParams } from "@/lib/localization/apiTz";

type OverviewRoute = Record<string, string | string[]> & { id: string };

export async function getRoomOverviewCore(
  request: NextRequest,
  context: {
    organizationTimezone: string | null;
    actor: import("@/features/auth/server/api-key/actor").ApiActor;
  },
  params: OverviewRoute,
) {
  const { searchParams } = new URL(request.url);
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const groupId = safeTrimOrUndefined(searchParams.get("groupId"));
  const { startDate, endDate } = resolveAnalyticsDateRange(
    searchParams,
    timeZone,
  );

  const result = await getRoomOverview(context.actor, params.id, {
    startDate,
    endDate,
    groupId,
    verifiedOnly: readVerifiedOnly(searchParams, AUDIT_VIEWER_VERIFIED),
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }

  return result;
}
