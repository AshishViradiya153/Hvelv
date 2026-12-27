import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { updateGroupBodySchema } from "@hvelv/shared/api/schemas/groups";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toGroup } from "@/features/sharing/server/groups/api-v1/schema";
import {
  archiveGroup,
  unarchiveGroup,
  updateGroup,
} from "@/features/sharing/server/groups/groups.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { ifMatchVersion } from "@/lib/api/rowVersion";
import { readJsonBody } from "@/lib/api/utils";

export async function updateGroupV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const body = updateGroupBodySchema.parse(await readJsonBody(request));
  const ifMatch = ifMatchVersion(request);
  if (body.isArchived !== undefined) {
    if (
      body.name !== undefined ||
      body.description !== undefined ||
      body.allowForEveryone !== undefined ||
      body.allowList !== undefined
    ) {
      throw new ApiError({
        code: "bad_request",
        message: "Unarchive the group before editing it.",
      });
    }
    const group = body.isArchived
      ? await archiveGroup(actorFromApiKey(context), id, ifMatch)
      : await unarchiveGroup(actorFromApiKey(context), id, ifMatch);
    if (!group) {
      throw new ApiError({ code: "not_found", message: "Group not found" });
    }
    return NextResponse.json({ data: toGroup(group) });
  }
  const group = await updateGroup(actorFromApiKey(context), id, body, ifMatch);
  if (!group) {
    throw new ApiError({ code: "not_found", message: "Group not found" });
  }
  return NextResponse.json({ data: toGroup(group) });
}
