import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import { resolveAnalyticsDateRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { listMostVisited } from "@/features/analytics/server/service/analytics.service";
import { mostVisitedParams } from "@/features/analytics/shared/dataroom/reads/analytics";

import "server-only";

import { NextRequest } from "next/server";

import { ApiError } from "@/lib/api/errors";
import { tzFromParams } from "@/lib/localization/apiTz";

type MostVisitedRoute = Record<string, string | string[]> & { id: string };

export async function listMostVisitedCore(
  request: NextRequest,
  context: {
    organizationTimezone: string | null;
    actor: import("@/features/auth/server/api-key/actor").ApiActor;
  },
  params: MostVisitedRoute,
) {
  const { searchParams } = new URL(request.url);
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const { startDate, endDate } = resolveAnalyticsDateRange(
    searchParams,
    timeZone,
  );
  const listParams = mostVisitedParams(searchParams);

  const result = await listMostVisited(context.actor, params.id, {
    groupId: safeTrimOrUndefined(searchParams.get("groupId")),
    startDate,
    endDate,
    ...listParams,
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }

  return result;
}
