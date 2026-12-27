import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import type { RoomRecord } from "@/features/content/server/queries/rooms/room";
import { serializeDataroom } from "@/features/datarooms/server/preview/serializeDataroom";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

function serializeRoom(room: RoomRecord, organizationId: string) {
  return serializeDataroom({ ...room, organizationId });
}

export async function getDataroomDetailV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const room = await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json({
    data: serializeRoom(room, context.organizationId),
  });
}
