import { updateGroupPermissionsBodySchema } from "@/features/sharing/server/groups/api-v1/schema";
import * as groups from "@/features/sharing/server/groups/groups.service";
import { getDataroomPermissionGrid } from "@/features/sharing/server/queries/permissions/dataroomPermissionGrid";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";

export async function getGroupPermissionsV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const groupId = routeParam(params, "id");
  if (!groupId) {
    throw new ApiError({
      code: "bad_request",
      message: "Group ID is required",
    });
  }
  const group = await groups.findGroup(actorFromApiKey(context), groupId);
  if (!group) {
    throw new ApiError({
      code: "not_found",
      message: "Group not found",
    });
  }
  if (!group.dataroomId) {
    throw new ApiError({
      code: "bad_request",
      message: "Group is not associated with a dataroom",
    });
  }
  const grid = await getDataroomPermissionGrid(
    group.dataroomId,
    context.organizationId,
    { ownerType: "GROUP", groupId },
  );
  return NextResponse.json({ data: grid });
}

/** v1 write: same shared core as the dashboard action (service enforces
 *  links:permissions + room-writable + locks; registry gates contacts:groups). */
export async function updateGroupPermissionsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  // No assertOrgScoped: narrowed keys may write for allowed rooms; the
  // core enforces dataroomAllowed + visibility (parity with GET).
  const groupId = routeParam(params, "id");
  if (!groupId) {
    throw new ApiError({
      code: "bad_request",
      message: "Group ID is required",
    });
  }
  const body = updateGroupPermissionsBodySchema.parse(
    await readJsonBody(request),
  );
  const result = await groups.updateGroupNodePermissions(
    actor,
    groupId,
    body.permissions,
  );
  return NextResponse.json({ data: { updated: result.updated } });
}
