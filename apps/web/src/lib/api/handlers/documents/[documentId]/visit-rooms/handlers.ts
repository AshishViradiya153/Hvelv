import "server-only";

import { NextResponse } from "next/server";

import { listDocumentVisitRooms } from "@/features/analytics/server/service/documentVisitRooms";
import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export async function getDocumentVisitRoomsV1(
  _request: Request,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const rooms = await listDocumentVisitRooms(actor, routeParam(params, "id"));
  return NextResponse.json({ data: { rooms } });
}
