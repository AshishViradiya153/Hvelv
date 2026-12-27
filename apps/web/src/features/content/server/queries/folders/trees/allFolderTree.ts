import "server-only";

import { asc, db, notInArray, type SQL } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import {
  scopedDescendantIds,
  type NodeScopeRef,
} from "@/features/content/server/nodes/service/helpers/queries";
import { buildSortedFolderTree } from "@/features/content/server/queries/folders/trees/folderTreeBuild";
import { nodeScopePrefix } from "@/features/content/server/queries/shared/scopeSql";
import { ApiError } from "@/lib/api/errors";
import type { FolderDbStatus } from "@/lib/constants";
import { andAll } from "@/lib/db/sqlPredicates";
import type { FolderTreeNode } from "@/lib/types/folderTree";

/** Hard memory bound for full-tree picker loads (mirrors export trees). */
const MAX_PICKER_FOLDERS = 20_000;

/** Picker full-tree load: name asc. */
export async function loadAllFolderTree(params: {
  scope: NodeScopeRef;
  status: FolderDbStatus;
  excludeFolderIds?: string[] | undefined;
}): Promise<FolderTreeNode[]> {
  let allExcludedIds: string[] | undefined;
  if (params.excludeFolderIds && params.excludeFolderIds.length > 0) {
    allExcludedIds = await scopedDescendantIds(
      db,
      params.scope,
      params.excludeFolderIds,
      10_000,
    );
  }

  const folders = await db.query.node.findMany({
    columns: {
      id: true,
      name: true,
      parentId: true,
    },
    where: {
      RAW: (t: typeof node) => {
        const conds: SQL[] = [
          nodeScopePrefix({
            ...params.scope,
            nodeType: "FOLDER",
            status: params.status,
            table: t,
          }),
        ];
        if (allExcludedIds && allExcludedIds.length > 0) {
          conds.push(notInArray(t.id, allExcludedIds));
        }
        return andAll(...conds);
      },
    },
    orderBy: (t) => [asc(t.name), asc(t.id)],
    limit: MAX_PICKER_FOLDERS + 1,
  });

  if (folders.length > MAX_PICKER_FOLDERS) {
    throw new ApiError({
      code: "payload_too_large",
      message:
        "This workspace has too many folders to load in one tree. Narrow the view or contact support.",
    });
  }

  return buildSortedFolderTree(folders);
}
