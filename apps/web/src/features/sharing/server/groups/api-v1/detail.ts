import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toGroup } from "@/features/sharing/server/groups/api-v1/schema";
import { findGroup } from "@/features/sharing/server/groups/groups.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import {
  readRowVersion,
  VERSIONED,
  withRowVersion,
} from "@/lib/api/rowVersion";

export async function getGroupV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const rowVersion = await readRowVersion(
    VERSIONED.group,
    id,
    context.organizationId,
  );
  const group = await findGroup(actorFromApiKey(context), id);
  if (!group) {
    throw new ApiError({ code: "not_found", message: "Group not found" });
  }
  return withRowVersion(
    NextResponse.json({ data: toGroup(group) }),
    rowVersion,
  );
}
