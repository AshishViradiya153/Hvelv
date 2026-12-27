import "server-only";

import { type NextRequest } from "next/server";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { trashFolder } from "@/features/folders/server/folders.service";
import { type RouteParams } from "@/lib/api/routeParams";
import { ifMatchVersion } from "@/lib/api/rowVersion";
import { deleteV1 } from "@/lib/api/v1Resource";

export async function deleteFolderV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return deleteV1({
    request,
    params,
    notFoundMessage: "Not found",
    remove: (id) =>
      trashFolder(actorFromApiKey(context), id, ifMatchVersion(request)),
  });
}
