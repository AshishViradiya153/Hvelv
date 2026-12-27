import { readRoomFilterOptionParams } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { listRoomViewerTargets } from "@/features/analytics/server/service/analytics.service";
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

type ViewerTargetsRoute = Record<string, string | string[]> & {
  id: string;
};

/** Target filter options for room viewers, matching `search`. */
export interface ViewerTargetsArgs {
  organizationId: OrganizationId;
  organizationTimezone: string | null;
  actor: ApiActor;
}

async function getViewerTargetsCore(
  request: NextRequest,
  context: ViewerTargetsArgs,
  params: ViewerTargetsRoute,
) {
  const { searchParams } = new URL(request.url);
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);

  const result = await listRoomViewerTargets(
    context.actor,
    params.id,
    readRoomFilterOptionParams(searchParams, timeZone),
  );
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }
  return result;
}

export async function getViewerTargetsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  return NextResponse.json({
    data: await getViewerTargetsCore(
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
