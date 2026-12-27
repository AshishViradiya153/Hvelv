import "server-only";

import {
  aliasedTable,
  and,
  asc,
  count,
  db,
  desc,
  inArray,
  notInArray,
  sql,
} from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import {
  countTreeDocs,
  scopedDescendantIds,
  type NodeScopeRef,
} from "@/features/content/server/nodes/service/helpers/queries";
import { nodeScopePrefix } from "@/features/content/server/queries/shared/scopeSql";
import { ApiError } from "@/lib/api/errors";
import type { FolderDbStatus } from "@/lib/constants";

/** Hard bound on direct-child rows (mirrors the full-tree picker cap). */
const MAX_TREE_CHILDREN = 20_000;

/** Sidebar/picker folder row (id-based, no path). */
export interface TreeFolder {
  id: string;
  name: string;
  parentId: string | null;
  position: string | null;
  createdAt?: Date | string | undefined;
  hasChildren: boolean;
  documentsCount: number;
}

export interface TreeRoot {
  folders: TreeFolder[];
}

const childNode = aliasedTable(node, "c");

type FolderTreeOptions = {
  scope: NodeScopeRef;
  status: FolderDbStatus;
  parentId?: string | null | undefined;
  excludeFolderIds?: string[] | undefined;
  tagIds?: string[] | undefined;
};

async function loadFolderTree(args: FolderTreeOptions): Promise<TreeFolder[]> {
  const { scope, status, parentId, excludeFolderIds, tagIds } = args;

  const excluded =
    excludeFolderIds && excludeFolderIds.length > 0
      ? new Set(await scopedDescendantIds(db, scope, excludeFolderIds, 10_000))
      : null;
  const notExcluded =
    excluded && excluded.size > 0
      ? notInArray(node.id, [...excluded])
      : undefined;

  const isLibrary = scope.space !== "DATAROOM";

  const rows = isLibrary
    ? await db
        .select({
          id: node.id,
          name: node.name,
          parentId: node.parentId,
          createdAt: node.createdAt,
        })
        .from(node)
        .where(
          and(
            nodeScopePrefix({
              ...scope,
              nodeType: "FOLDER",
              status,
              parentId,
            }),
            notExcluded,
          ),
        )
        .orderBy(desc(node.createdAt), asc(node.id))
        .limit(MAX_TREE_CHILDREN + 1)
    : await db
        .select({
          id: node.id,
          name: node.name,
          parentId: node.parentId,
          position: node.position,
          createdAt: node.createdAt,
        })
        .from(node)
        .where(
          and(
            nodeScopePrefix({
              ...scope,
              nodeType: "FOLDER",
              status,
              parentId,
            }),
            notExcluded,
          ),
        )
        .orderBy(sql`${node.position} collate "C" asc`, asc(node.id))
        .limit(MAX_TREE_CHILDREN + 1);

  if (rows.length === 0) return [];
  if (rows.length > MAX_TREE_CHILDREN) {
    throw new ApiError({
      code: "payload_too_large",
      message:
        "This folder has too many subfolders to load in one tree. Narrow the view or contact support.",
    });
  }

  const folderIds = rows.map((r) => r.id);
  const [childCounts, docCounts] = await Promise.all([
    countDirectChildFolders(scope, folderIds, status, excluded),
    countTreeDocs(db, scope, folderIds, status, tagIds),
  ]);

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    parentId: r.parentId,
    position: (r as { position?: string | null | undefined }).position ?? null,
    createdAt: r.createdAt,
    hasChildren: (childCounts.get(r.id) ?? 0) > 0,
    documentsCount: docCounts.get(r.id) ?? 0,
  }));
}

/** Direct child FOLDER rows per parent (expand-chevron signal). */
async function countDirectChildFolders(
  scope: NodeScopeRef,
  folderIds: string[],
  status: FolderDbStatus,
  excluded: Set<string> | null,
): Promise<Map<string, number>> {
  const childScope = nodeScopePrefix({
    ...scope,
    nodeType: "FOLDER",
    status,
    table: childNode,
  });
  const childRows = await db
    .select({ parentId: childNode.parentId, c: count() })
    .from(childNode)
    .where(
      and(
        inArray(childNode.parentId, folderIds),
        childScope,
        excluded && excluded.size > 0
          ? notInArray(childNode.id, [...excluded])
          : undefined,
      ),
    )
    .groupBy(childNode.parentId);

  const childCounts = new Map<string, number>();
  for (const row of childRows) {
    if (row.parentId) childCounts.set(row.parentId, Number(row.c));
  }
  return childCounts;
}

export async function getFolderTreeRoot(params: {
  scope: NodeScopeRef;
  folderStatus?: FolderDbStatus | undefined;
  tagIds?: string[] | undefined;
  excludeFolderIds?: string[] | undefined;
}): Promise<TreeRoot> {
  return {
    folders: await loadFolderTree({
      scope: params.scope,
      status: params.folderStatus ?? "active",
      parentId: null,
      excludeFolderIds: params.excludeFolderIds,
      tagIds: params.tagIds,
    }),
  };
}

export async function getFolderTreeChildren(params: {
  scope: NodeScopeRef;
  parentId: string | null;
  folderStatus?: FolderDbStatus | undefined;
  tagIds?: string[] | undefined;
  excludeFolderIds?: string[] | undefined;
}): Promise<TreeRoot> {
  return {
    folders: await loadFolderTree({
      scope: params.scope,
      status: params.folderStatus ?? "active",
      parentId: params.parentId === "" ? null : params.parentId,
      excludeFolderIds: params.excludeFolderIds,
      tagIds: params.tagIds,
    }),
  };
}
