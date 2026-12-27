import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { updateDataroom } from "@/features/datarooms/server/datarooms.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { ifMatchVersion } from "@/lib/api/rowVersion";

/** Archive a dataroom (v1 DELETE = soft archive; PATCH with `isArchived=false` restores). */
export async function archiveDataroomV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const updated = await updateDataroom(
    actorFromApiKey(context),
    id,
    { isArchived: true },
    ifMatchVersion(request),
  );
  if (!updated) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }
  return new NextResponse(null, { status: 204 });
}
