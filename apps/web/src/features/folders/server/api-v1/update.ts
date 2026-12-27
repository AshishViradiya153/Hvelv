import "server-only";

import { type NextRequest } from "next/server";

import { updateFolderBodySchema } from "@hvelv/shared/api/schemas/folders";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toFolder } from "@/features/folders/server/api-v1/schema";
import { updateFolder } from "@/features/folders/server/folders.service";
import { type RouteParams } from "@/lib/api/routeParams";
import { ifMatchVersion } from "@/lib/api/rowVersion";
import { updateV1 } from "@/lib/api/v1Resource";

export async function updateFolderV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return updateV1({
    request,
    params,
    schema: updateFolderBodySchema,
    notFoundMessage: "Not found",
    update: (id, body) =>
      updateFolder(actorFromApiKey(context), id, body, ifMatchVersion(request)),
    toEntry: toFolder,
  });
}
