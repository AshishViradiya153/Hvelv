/* @license Enterprise */

import { readPageParams } from "@/features/content/shared/tables/params/tableParams";
import {
  getTasksList,
  getTasksSummary,
} from "@/features/datarooms/server/queries/roomTasks";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  parseTaskBoxFilterParam,
  parseTaskRequestAttention,
  parseTaskStatusesParam,
} from "@/features/datarooms/lib/tasks";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

interface DataroomTasksRouteParams extends RouteParams {
  id: string;
}

export async function getRoomTasksCore(
  request: NextRequest,
  args: { organizationId: string },
  params: DataroomTasksRouteParams,
) {
  const dataroomId = params.id;

  const searchParams = request.nextUrl.searchParams;
  const view = searchParams.get("view");
  const filterParam = searchParams.get("filter");
  const filter = parseTaskBoxFilterParam(filterParam);
  if (filterParam?.trim() && !filter) {
    throw new ApiError({ code: "bad_request", message: "Invalid task filter" });
  }

  const attentionParam = searchParams.get("attention");
  const attention = parseTaskRequestAttention(attentionParam);
  if (attentionParam?.trim() && !attention) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid task attention",
    });
  }

  if (view === "summary") {
    const summary = await getTasksSummary({
      dataRoomId: dataroomId,
      organizationId: args.organizationId,
      filter,
      attention,
    });
    return summary;
  }

  if (searchParams.get("list") !== "1") {
    throw new ApiError({
      code: "bad_request",
      message: "view=summary or list=1 is required",
    });
  }

  const unsectioned = searchParams.get("unsectioned") === "1";
  const sectionId = searchParams.get("sectionId") ?? undefined;
  const { page, perPage } = readPageParams(searchParams);
  const sort = searchParams.get("sort") || undefined;
  const title = searchParams.get("title") || undefined;
  const statuses = parseTaskStatusesParam(searchParams.get("statuses"));
  const assignees = searchParams.get("assignees") || undefined;
  const startFrom = searchParams.get("startFrom") || undefined;
  const startTo = searchParams.get("startTo") || undefined;
  const dueFrom = searchParams.get("dueFrom") || undefined;
  const dueTo = searchParams.get("dueTo") || undefined;
  const actionTypes = searchParams.get("actionTypes") || undefined;
  const createdBy = searchParams.get("createdBy")?.trim() || undefined;

  if (!unsectioned && !sectionId) {
    throw new ApiError({
      code: "bad_request",
      message: "sectionId or unsectioned is required for task list",
    });
  }

  const list = await getTasksList({
    dataRoomId: dataroomId,
    organizationId: args.organizationId,
    sectionId,
    unsectioned,
    page,
    perPage,
    sort,
    title,
    filter,
    attention,
    statuses,
    assignees,
    startFrom,
    startTo,
    dueFrom,
    dueTo,
    actionTypes,
    createdBy,
  });

  return list;
}

export async function getRoomTasksV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json({
    data: await getRoomTasksCore(
      request,
      { organizationId: context.organizationId },
      { ...params, id: routeParam(params, "id") },
    ),
  });
}
