import "server-only";

import { type NextRequest } from "next/server";

import { createFolderBodySchema } from "@hvelv/shared/api/schemas/folders";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toFolder } from "@/features/folders/server/api-v1/schema";
import { createFolder } from "@/features/folders/server/folders.service";
import { createV1 } from "@/lib/api/v1Resource";

export async function createFolderV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  return createV1({
    request,
    schema: createFolderBodySchema,
    create: (body) => createFolder(actorFromApiKey(context), body),
    toEntry: toFolder,
    location: (folder) => `/api/v1/folders/${folder.id}`,
  });
}
