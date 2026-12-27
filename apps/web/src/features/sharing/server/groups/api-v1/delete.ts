import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { groupsDeleteQuerySchema } from "@hvelv/shared/api/schemas/groups";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import {
  archiveGroup,
  deleteGroup,
} from "@/features/sharing/server/groups/groups.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { ifMatchVersion } from "@/lib/api/rowVersion";
import { stripLocatorParams } from "@/lib/api/v1Resource";

export async function deleteGroupV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const { permanent } = groupsDeleteQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const ifMatch = ifMatchVersion(request);
  if (permanent) {
    const ok = await deleteGroup(actorFromApiKey(context), id, ifMatch);
    if (!ok) {
      throw new ApiError({ code: "not_found", message: "Group not found" });
    }
  } else {
    const group = await archiveGroup(actorFromApiKey(context), id, ifMatch);
    if (!group) {
      throw new ApiError({ code: "not_found", message: "Group not found" });
    }
  }
  return new NextResponse(null, { status: 204 });
}
