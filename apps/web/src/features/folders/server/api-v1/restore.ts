import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toFolder } from "@/features/folders/server/api-v1/schema";
import { restoreFolder } from "@/features/folders/server/folders.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export async function restoreFolderV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const folder = await restoreFolder(actorFromApiKey(context), id);
  if (!folder) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return NextResponse.json({ data: toFolder(folder) });
}
