import { getTreeRoot as fetchTreeRoot } from "@/features/content/server/queries/folders/trees/treeRoot";
import { readTagIds } from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import {
  assertValidTagIdParams,
  parseExcludeFolderIds,
} from "@/lib/api/placementParams";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { folderDbStatusFromActive } from "@/lib/constants/content";

interface RoomTreeRootRouteParams extends RouteParams {
  id: string;
}

export async function getTreeRootCore(
  request: NextRequest,
  _args: { organizationId: string },
  params: RoomTreeRootRouteParams,
) {
  const excludeFolderIds = parseExcludeFolderIds(request.nextUrl.searchParams);
  assertValidTagIdParams(request.nextUrl.searchParams);
  const result = await fetchTreeRoot({
    dataroomId: params.id,
    folderStatus: folderDbStatusFromActive(
      request.nextUrl.searchParams.get("activeFilter"),
    ),
    tagIds: readTagIds(request.nextUrl.searchParams),
    excludeFolderIds,
  });

  return result;
}

export async function getTreeRootV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json(
    await getTreeRootCore(
      request,
      { organizationId: context.organizationId },
      { ...params, id: routeParam(params, "id") },
    ),
  );
}
