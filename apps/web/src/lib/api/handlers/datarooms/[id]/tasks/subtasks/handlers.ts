/* @license Enterprise */

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { asc, db, eq, isNull, sql } from "@hvelv/db";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { requireBoardItemInRoom } from "@/lib/actions/board/boardGuards";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { andAll } from "@/lib/db/sqlPredicates";

interface TaskSubtasksParams extends RouteParams {
  id: string;
}

export async function getDataroomTaskSubtasksCore(
  request: NextRequest,
  args: { organizationId: string },
  params: TaskSubtasksParams,
) {
  const parentItemId = request.nextUrl.searchParams.get("parentItemId")?.trim();
  if (!parentItemId) {
    throw new ApiError({
      code: "bad_request",
      message: "parentItemId is required",
    });
  }

  const dataroomId = params.id;
  // Delete confirm needs the true child count including archived ones.
  const includeArchived =
    request.nextUrl.searchParams.get("includeArchived") === "1";

  await requireBoardItemInRoom({
    itemId: parentItemId,
    dataRoomId: dataroomId,
    organizationId: args.organizationId,
    notFoundMessage: "Parent task not found",
  });

  const rows = await db.query.dataRoomBoardItem.findMany({
    columns: {
      id: true,
      title: true,
      status: true,
      orderIndex: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.parentItemId, parentItemId),
          eq(t.dataRoomId, dataroomId),
          includeArchived ? sql`true` : isNull(t.archivedAt),
        ),
    },
    // Byte order to match the COLLATE "C" read path (ASCII FI keys).
    orderBy: (t) => [sql`${t.orderIndex} collate "C" asc`, asc(t.id)],
  });

  const subtasks = rows;

  return { subtasks };
}

export async function getDataroomTaskSubtasksV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json({
    data: await getDataroomTaskSubtasksCore(
      request,
      { organizationId: context.organizationId },
      { ...params, id: routeParam(params, "id") },
    ),
  });
}
