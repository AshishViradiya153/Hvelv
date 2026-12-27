import type { OrganizationId } from "@hvelv/shared/lib/ids";

import {
  readAnalyticsPagingParams,
  resolveAnalyticsDateRange,
} from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import {
  listRoomAuditActors,
  listRoomAuditLogs,
  listRoomAuditTargets,
} from "@/features/analytics/server/service/analytics.service";
import { isDataroomAuditAction } from "@/features/analytics/shared/audit/auditLogTypes";
import {
  actorFromApiKey,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { readVerifiedOnly } from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { clientCacheHeaders } from "@/lib/api/clientCache";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  optionalFilterParam,
  parseAuditActorType,
  parseSinceDateParam,
  requireKnownAction,
} from "@/lib/api/handlers/audit-logs/params";
import { readJsonList } from "@/lib/api/queryParams";
import {
  routeParam,
  type RouteParams as BaseRouteParams,
} from "@/lib/api/routeParams";
import { AUDIT_LOG_VERIFIED } from "@/lib/constants/tableQueryKeys";
import { tzFromParams } from "@/lib/localization/apiTz";

type RouteParams = BaseRouteParams & {
  id: string;
};

function knownActions(values: string[] | undefined): string[] | undefined {
  return values?.map((a) => requireKnownAction(a, isDataroomAuditAction));
}

type RoomAuditDimensionParams = {
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  groupId?: string | undefined;
  verifiedOnly?: boolean | undefined;
  search?: string | undefined;
  include?: string[] | undefined;
};

function roomAuditResponse(result: unknown, envelope = false) {
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }
  return NextResponse.json(envelope ? { data: result } : result, {
    headers: clientCacheHeaders({ maxAgeSeconds: 60 }),
  });
}

export interface RoomAuditArgs {
  organizationId: OrganizationId;
  organizationTimezone: string | null;
  actor: ApiActor;
}

async function listRoomAuditDimensionCore(
  request: NextRequest,
  context: RoomAuditArgs,
  params: RouteParams,
  list: (
    actor: ApiActor,
    dataroomId: string,
    filters: RoomAuditDimensionParams,
  ) => Promise<unknown>,
  envelope = false,
) {
  const { searchParams } = request.nextUrl;
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const { startDate, endDate } = resolveAnalyticsDateRange(
    searchParams,
    timeZone,
  );
  const result = await list(context.actor, params.id, {
    startDate,
    endDate,
    groupId: optionalFilterParam(searchParams, "groupId"),
    verifiedOnly: readVerifiedOnly(searchParams, AUDIT_LOG_VERIFIED),
    search: searchParams.get("search")?.trim() || undefined,
    include: readJsonList(searchParams, "include"),
  });
  return roomAuditResponse(result, envelope);
}

export async function listDataroomAuditActorsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  return listRoomAuditDimensionCore(
    request,
    {
      organizationId: context.organizationId,
      organizationTimezone: context.organization.timezone,
      actor,
    },
    { ...params, id: dataroomId },
    listRoomAuditActors,
    true,
  );
}

export async function listDataroomAuditTargetsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  return listRoomAuditDimensionCore(
    request,
    {
      organizationId: context.organizationId,
      organizationTimezone: context.organization.timezone,
      actor,
    },
    { ...params, id: dataroomId },
    listRoomAuditTargets,
    true,
  );
}

export async function listRoomAuditLogsCore(
  request: NextRequest,
  context: RoomAuditArgs,
  params: RouteParams,
) {
  const { searchParams } = request.nextUrl;
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const { page, perPage, cursor } = readAnalyticsPagingParams(searchParams);

  const actorType = parseAuditActorType(searchParams);

  const { startDate, endDate } = resolveAnalyticsDateRange(
    searchParams,
    timeZone,
  );
  const sinceDate = parseSinceDateParam(searchParams);

  const action = optionalFilterParam(searchParams, "action");
  const taskId = optionalFilterParam(searchParams, "taskId");
  const result = await listRoomAuditLogs(context.actor, params.id, {
    page,
    perPage,
    cursor,
    groupId: optionalFilterParam(searchParams, "groupId"),
    action: action
      ? requireKnownAction(action, isDataroomAuditAction)
      : undefined,
    actorType,
    viewId: optionalFilterParam(searchParams, "viewId"),
    startDate,
    endDate,
    sinceDate,
    verifiedOnly: readVerifiedOnly(searchParams, AUDIT_LOG_VERIFIED),
    actors: readJsonList(searchParams, "actors"),
    actions: knownActions(readJsonList(searchParams, "actions")),
    targets: readJsonList(searchParams, "targets"),
    taskId,
    // Task readers fetch every row; totals and filter options are unused.
    ...(taskId ? { includeActionOptions: false, includeTotal: false } : {}),
  });
  return roomAuditResponse(result);
}
