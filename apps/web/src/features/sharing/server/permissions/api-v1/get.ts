import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toLinkPermission } from "@/features/sharing/server/permissions/api-v1/schema";
import { listLinkPermissions } from "@/features/sharing/server/permissions/link-permissions.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export async function getLinkPermissionsV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const permissions = await listLinkPermissions(actorFromApiKey(context), id);
  if (!permissions) {
    throw new ApiError({ code: "not_found", message: "Link not found" });
  }
  return NextResponse.json({ data: permissions.map(toLinkPermission) });
}
