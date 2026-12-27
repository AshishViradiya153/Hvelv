import { readRoomFilterOptionParams } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { listRoomVisitViewers } from "@/features/analytics/server/service/analytics.service";
import {
  actorFromApiKey,
  assertOrgScoped,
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

type RecentVisitViewersRoute = Record<string, string | string[]> & {
  id: string;
};

/** Viewer filter options for recent visits, matching `search`. */
export interface RecentVisitViewersArgs {
  organizationId: OrganizationId;
  organizationTimezone: string | null;
  actor: ApiActor;
}

async function getRecentVisitViewersCore(
  request: NextRequest,
  context: RecentVisitViewersArgs,
  params: RecentVisitViewersRoute,
) {
  const { searchParams } = new URL(request.url);
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);

  const result = await listRoomVisitViewers(
    context.actor,
    params.id,
    readRoomFilterOptionParams(searchParams, timeZone),
  );
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }
  return result;
}

export async function getRecentVisitViewersV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  return NextResponse.json({
    data: await getRecentVisitViewersCore(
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
