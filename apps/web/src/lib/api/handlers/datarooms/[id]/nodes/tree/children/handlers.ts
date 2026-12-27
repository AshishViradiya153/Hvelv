import { getFolderChildren as fetchFolderChildren } from "@/features/content/server/queries/folders/trees/treeRoot";
import { readTagIds } from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import {
  assertValidTagIdParams,
  parseExcludeFolderIds,
  parseTreeParentParam,
} from "@/lib/api/placementParams";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { folderDbStatusFromActive } from "@/lib/constants/content";

interface FolderChildrenParams extends RouteParams {
  id: string;
}

export async function getFolderChildrenCore(
  request: NextRequest,
  _args: { organizationId: string },
  params: FolderChildrenParams,
) {
  const parentId = parseTreeParentParam(request.nextUrl.searchParams);

  assertValidTagIdParams(request.nextUrl.searchParams);
  const tagIds = readTagIds(request.nextUrl.searchParams);
  const excludeFolderIds = parseExcludeFolderIds(request.nextUrl.searchParams);

  const result = await fetchFolderChildren({
    dataroomId: params.id,
    parentId,
    folderStatus: folderDbStatusFromActive(
      request.nextUrl.searchParams.get("activeFilter"),
    ),
    tagIds,
    excludeFolderIds,
  });

  return result;
}

export async function getFolderChildrenV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json(
    await getFolderChildrenCore(
      request,
      { organizationId: context.organizationId },
      { ...params, id: routeParam(params, "id") },
    ),
  );
}
