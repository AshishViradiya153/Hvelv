import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import { resolveAnalyticsDateRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { listRoomVisits } from "@/features/analytics/server/service/analytics.service";
import { recentVisitsParams } from "@/features/analytics/shared/dataroom/reads/analytics";
import {
  actorFromApiKey,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import type { OrganizationId } from "@hvelv/shared/lib/ids";

import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { tzFromParams } from "@/lib/localization/apiTz";

type RecentVisitsRoute = Record<string, string | string[]> & { id: string };

export interface RecentVisitsArgs {
  organizationId: OrganizationId;
  organizationTimezone: string | null;
  actor: ApiActor;
}

async function getRecentVisitsCore(
  request: NextRequest,
  context: RecentVisitsArgs,
  params: RecentVisitsRoute,
) {
  const { searchParams } = new URL(request.url);
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const groupId = safeTrimOrUndefined(searchParams.get("groupId"));
  const linkId = safeTrimOrUndefined(searchParams.get("linkId"));
  const { startDate, endDate } = resolveAnalyticsDateRange(
    searchParams,
    timeZone,
  );
  const listParams = recentVisitsParams(searchParams);

  const result = await listRoomVisits(context.actor, params.id, {
    startDate,
    endDate,
    groupId,
    linkId,
    ...listParams,
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }

  return result;
}

export async function getRecentVisitsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  return NextResponse.json({
    data: await getRecentVisitsCore(
      request,
      {
        organizationId: context.organizationId,
        organizationTimezone: context.organization.timezone,
        actor,
      },
      { id: dataroomId },
    ),
  });
}
