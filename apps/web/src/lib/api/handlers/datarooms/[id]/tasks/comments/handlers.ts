/* @license Enterprise */

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { asc, db, eq, gt } from "@hvelv/db";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { requireBoardItemInRoom } from "@/lib/actions/board/boardGuards";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { decText } from "@/lib/crypto/encrypt";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { isUuid } from "@/lib/utils/isUuid";

interface TaskCommentsParams extends RouteParams {
  id: string;
}

export async function getDataroomTaskCommentsCore(
  request: NextRequest,
  args: { organizationId: string },
  params: TaskCommentsParams,
  paginate = true,
) {
  const itemId = request.nextUrl.searchParams.get("itemId")?.trim();
  if (!itemId) {
    throw new ApiError({
      code: "bad_request",
      message: "itemId is required",
    });
  }

  const dataroomId = params.id;

  await requireBoardItemInRoom({
    itemId,
    dataRoomId: dataroomId,
    organizationId: args.organizationId,
    notFoundMessage: "Task not found",
  });

  // Bearer callers page; the dashboard needs the full comment history.
  const limit = paginate
    ? Math.min(
        Math.max(
          Number(request.nextUrl.searchParams.get("limit") ?? 200) || 200,
          1,
        ),
        500,
      )
    : undefined;
  const afterRaw = paginate ? request.nextUrl.searchParams.get("after") : null;
  const [afterAt, afterId] = afterRaw ? afterRaw.split("|") : [null, null];
  if (
    afterRaw &&
    (!afterAt ||
      !afterId ||
      Number.isNaN(Date.parse(afterAt)) ||
      !isUuid(afterId))
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid comments cursor",
    });
  }
  const afterDate =
    afterAt && afterId && !Number.isNaN(Date.parse(afterAt))
      ? new Date(afterAt)
      : null;

  const rows = await db.query.dataRoomBoardItemComment.findMany({
    columns: {
      id: true,
      body: true,
      createdAt: true,
      updatedAt: true,
      userId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.itemId, itemId),
          ...(afterDate && afterId
            ? [
                orAll(
                  gt(t.createdAt, afterDate),
                  andAll(eq(t.createdAt, afterDate), gt(t.id, afterId)),
                ),
              ]
            : []),
        ),
    },
    orderBy: (t) => [asc(t.createdAt), asc(t.id)],
    limit: limit === undefined ? undefined : limit + 1,
    with: {
      User: {
        columns: {
          id: true,
          name: true,
          email: true,
          image: true,
        },
      },
    },
  });

  const hasMore = limit !== undefined && rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  const nextCursor =
    hasMore && last ? `${last.createdAt.toISOString()}|${last.id}` : null;
  return {
    comments: page.map(({ User, ...c }) => ({
      id: c.id,
      body: decText(c.body),
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
      userId: c.userId,
      user: User,
    })),
    ...(nextCursor ? { nextCursor } : {}),
  };
}

export async function getDataroomTaskCommentsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json({
    data: await getDataroomTaskCommentsCore(
      request,
      { organizationId: context.organizationId },
      { ...params, id: routeParam(params, "id") },
      context.transport !== "session",
    ),
  });
}
