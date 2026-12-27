import "server-only";

import { type NextRequest } from "next/server";

import { foldersListQuerySchema } from "@hvelv/shared/api/schemas/folders";

import { type ApiKeyContext } from "@/features/auth/server";
import {
  FOLDER_FIELDS_ALLOWED,
  toFolder,
} from "@/features/folders/server/api-v1/schema";
import {
  countFolders,
  listFolders,
} from "@/features/folders/server/folders.service";
import { listV1 } from "@/lib/api/v1Resource";

const SORT_KEY = "folders:createdAt";

export async function listFoldersV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  return listV1({
    request,
    context,
    schema: foldersListQuerySchema,
    expandable: [],
    fieldsAllowed: FOLDER_FIELDS_ALLOWED,
    expand: undefined,
    sortKey: SORT_KEY,
    list: (actor, query, page) =>
      listFolders(actor, {
        dataroomId: query.dataroomId,
        // `root` is the top level; absent means every depth.
        parentId: query.parentId === "root" ? null : query.parentId,
        take: page.take,
        after: page.after,
        before: page.before,
        order: page.order,
      }),
    count: (actor, query) =>
      countFolders(actor, {
        dataroomId: query.dataroomId,
        // Mirror the list callback's `root` mapping exactly.
        parentId: query.parentId === "root" ? null : query.parentId,
      }),
    positionOf: (folder) => ({ at: folder.createdAt, id: folder.id }),
    toEntry: toFolder,
  });
}
