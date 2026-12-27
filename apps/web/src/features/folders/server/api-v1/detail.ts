import "server-only";

import { type NextRequest } from "next/server";

import { type ApiKeyContext } from "@/features/auth/server";
import {
  FOLDER_FIELDS_ALLOWED,
  toFolder,
} from "@/features/folders/server/api-v1/schema";
import { findFolder } from "@/features/folders/server/folders.service";
import { type RouteParams } from "@/lib/api/routeParams";
import { VERSIONED } from "@/lib/api/rowVersion";
import { getDetailV1 } from "@/lib/api/v1Resource";

export async function getFolderV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return getDetailV1({
    request,
    context,
    params,
    table: VERSIONED.folder,
    notFoundMessage: "Not found",
    find: (actor, id) => findFolder(actor, id),
    expandable: [],
    fieldsAllowed: FOLDER_FIELDS_ALLOWED,
    toEntry: toFolder,
  });
}
