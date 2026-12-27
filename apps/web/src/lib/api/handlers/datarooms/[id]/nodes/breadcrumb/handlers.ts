import { roomFolderBreadcrumbs } from "@/features/content/server/queries/rooms/roomBreadcrumbs";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { folderDbStatusFromActive } from "@/lib/constants/content";

async function getRoomBreadcrumbsCore(
  request: NextRequest,
  dataroomId: string,
) {
  const searchParams = request.nextUrl.searchParams;
  const targetFolderId = searchParams.get("folderId");
  const folderStatus = folderDbStatusFromActive(
    searchParams.get("activeFilter"),
  );

  if (!targetFolderId) {
    return { folders: [] };
  }

  const folders = await roomFolderBreadcrumbs(targetFolderId, dataroomId, {
    folderStatus,
  });

  return { folders };
}

export async function getRoomBreadcrumbsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  return NextResponse.json(await getRoomBreadcrumbsCore(request, dataroomId));
}
