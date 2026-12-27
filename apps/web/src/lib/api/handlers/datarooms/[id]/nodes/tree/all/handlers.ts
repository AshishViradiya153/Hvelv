import { getAllRoomFolders as fetchAllRoomFolders } from "@/features/content/server/queries/folders/trees/allRoomFolders";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { parseExcludeFolderIds } from "@/lib/api/placementParams";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

interface AllRoomFoldersRouteParams extends RouteParams {
  id: string;
}

export async function getAllRoomFoldersCore(
  request: NextRequest,
  args: { organizationId: string },
  params: AllRoomFoldersRouteParams,
) {
  const searchParams = request.nextUrl.searchParams;
  const excludeFolderIds = parseExcludeFolderIds(searchParams);

  const folders = await fetchAllRoomFolders({
    dataroomId: params.id,
    organizationId: args.organizationId,
    excludeFolderIds,
  });

  return folders;
}

export async function getAllRoomFoldersV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json(
    await getAllRoomFoldersCore(
      request,
      { organizationId: context.organizationId },
      { ...params, id: routeParam(params, "id") },
    ),
  );
}
