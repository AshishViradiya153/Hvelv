import "server-only";

import { sql, type DbOrTx, type SQL } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import {
  EMPTY_SUBTREE_COUNTS,
  type SubtreeCounts,
} from "@/features/content/server/nodes/service/lifecycle/subtreeCounts";
import {
  nodeSpaceSql,
  type NodeSpaceScope,
} from "@/features/content/server/queries/shared/scopeSql";
import { ApiError } from "@/lib/api/errors";
import type { FolderDbStatus } from "@/lib/constants";
import { isUuid } from "@/lib/utils/isUuid";
import { sqlTextList } from "@/lib/utils/sql";

import { MAX_TREE_DEPTH } from "./treeDepth";

export type { SubtreeCounts } from "@/features/content/server/nodes/service/lifecycle/subtreeCounts";

export type NodeScopeRef =
  | {
      space: "DATAROOM";
      dataRoomId: string;
      organizationId?: string | undefined;
      ownerId?: string | undefined;
    }
  | { space: "LIBRARY"; organizationId: string; ownerId?: string | undefined }
  | { space: "PERSONAL"; organizationId: string; ownerId: string };

function toSpaceScope(scope: NodeScopeRef): NodeSpaceScope {
  if (scope.space === "DATAROOM") {
    return {
      spaceType: "DATAROOM",
      dataRoomId: scope.dataRoomId,
      organizationId: scope.organizationId,
      ownerId: scope.ownerId,
    };
  }
  if (scope.space === "PERSONAL") {
    return {
      spaceType: "PERSONAL",
      organizationId: scope.organizationId,
      ownerId: scope.ownerId,
    };
  }
  return {
    spaceType: "LIBRARY",
    organizationId: scope.organizationId,
    ownerId: scope.ownerId,
  };
}

/** One downward walk from the topmost requested roots; each row carries the
 *  requested roots on its path, so a node under k nested roots is visited once
 *  and unnest()ed to k rows instead of being re-walked k times. */
function rootPathsCte(
  scope: { anchor: SQL; step: SQL },
  folderIds: string[],
  status: FolderDbStatus,
): SQL {
  const ids = sqlTextList(folderIds);
  return sql`
    requested AS (
      SELECT n.id FROM node n
      WHERE n.id IN (${ids}) AND ${scope.anchor} AND n."status" = ${status}
    ),
    up AS (
      SELECT n.id, n."parentId", n.id AS "rootId", 0 AS depth
      FROM node n JOIN requested r ON r.id = n.id
      UNION ALL
      SELECT n.id, n."parentId", up."rootId", up.depth + 1
      FROM node n JOIN up ON n.id = up."parentId"
      WHERE ${scope.step} AND n."status" = ${status}
        AND up.depth < ${MAX_TREE_DEPTH}
    ),
    topmost AS (
      SELECT id FROM requested
      WHERE id NOT IN (SELECT "rootId" FROM up WHERE depth > 0)
    ),
    down AS (
      SELECT n.id, n."parentId", n."nodeType",
        CASE WHEN n.id IN (${ids})
          THEN ARRAY[n.id] ELSE ARRAY[]::uuid[] END AS roots,
        0 AS depth
      FROM node n
      WHERE n.id IN (SELECT id FROM topmost) AND ${scope.anchor}
        AND n."status" = ${status}
      UNION ALL
      SELECT n.id, n."parentId", n."nodeType",
        d.roots || CASE WHEN n.id IN (${ids})
          THEN ARRAY[n.id] ELSE ARRAY[]::uuid[] END,
        d.depth + 1
      FROM node n JOIN down d ON n."parentId" = d.id
      WHERE ${scope.step} AND n."status" = ${status}
        AND d.depth < ${MAX_TREE_DEPTH}
    )`;
}

/** Recursive docs+child-folders counts per root (excludes root row). */
async function countSubtreeByFolders(
  dbOrTx: DbOrTx,
  scope: NodeScopeRef,
  folderIds: string[],
  status: FolderDbStatus,
): Promise<Map<string, SubtreeCounts>> {
  const result = new Map<string, SubtreeCounts>();
  if (folderIds.length === 0) return result;

  const scopeFilter = nodeSpaceSql(toSpaceScope(scope));

  const { rows } = await dbOrTx.execute<{
    root: string;
    docs: number;
    folders: number;
  }>(
    sql`WITH RECURSIVE ${rootPathsCte(scopeFilter, folderIds, status)}
      SELECT r AS root,
        count(*) FILTER (WHERE d."nodeType" = 'DOCUMENT')::int AS docs,
        count(*) FILTER (WHERE d."nodeType" = 'FOLDER')::int AS folders
      FROM down d CROSS JOIN LATERAL unnest(d.roots) AS r
      WHERE d.id <> r
      GROUP BY r`,
  );
  for (const r of rows) {
    result.set(r.root, {
      documents: r.docs,
      folders: r.folders,
    });
  }
  // CTE omits empty roots - fill zeros so the map covers every requested id.
  for (const id of folderIds) {
    if (!result.has(id)) result.set(id, { ...EMPTY_SUBTREE_COUNTS });
  }
  return result;
}

export async function countRoomSubtreeByFolders(
  dbOrTx: DbOrTx,
  dataroomId: string,
  folderIds: string[],
  status: FolderDbStatus,
  ownerId?: string | undefined,
): Promise<Map<string, SubtreeCounts>> {
  return countSubtreeByFolders(
    dbOrTx,
    { space: "DATAROOM", dataRoomId: dataroomId, ownerId },
    folderIds,
    status,
  );
}

export async function countLibSubtreeByFolders(
  dbOrTx: DbOrTx,
  organizationId: string,
  folderIds: string[],
  status: FolderDbStatus,
): Promise<Map<string, SubtreeCounts>> {
  return countSubtreeByFolders(
    dbOrTx,
    { space: "LIBRARY", organizationId },
    folderIds,
    status,
  );
}

export async function countPersonalFolders(
  dbOrTx: DbOrTx,
  organizationId: string,
  ownerId: string,
  folderIds: string[],
  status: FolderDbStatus,
): Promise<Map<string, SubtreeCounts>> {
  return countSubtreeByFolders(
    dbOrTx,
    { space: "PERSONAL", organizationId, ownerId },
    folderIds,
    status,
  );
}

/** Tree badge: recursive DOCUMENT counts (optional tag filter). */
export async function countTreeDocs(
  dbOrTx: DbOrTx,
  scope: NodeScopeRef,
  folderIds: string[],
  status: FolderDbStatus,
  tagIds?: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (folderIds.length === 0) return map;

  const scopeFilter = nodeSpaceSql(toSpaceScope(scope));
  const validTagIds = (tagIds ?? []).filter(isUuid);
  const tagCond =
    tagIds === undefined
      ? sql``
      : validTagIds.length > 0
        ? sql`AND EXISTS (
        SELECT 1 FROM "nodeTag" nt WHERE nt."nodeId" = n.id AND nt."tagId" IN (${sqlTextList(validTagIds)})
      )`
        : sql`AND false`;

  const { rows } = await dbOrTx.execute<{ root: string; n: number }>(
    sql`WITH RECURSIVE ${rootPathsCte(scopeFilter, folderIds, status)}
      SELECT r AS root, count(*)::int AS n
      FROM down d JOIN node n ON n.id = d.id
      CROSS JOIN LATERAL unnest(d.roots) AS r
      WHERE n."nodeType" = 'DOCUMENT' ${tagCond}
      GROUP BY r`,
  );
  for (const r of rows) {
    map.set(r.root, r.n);
  }
  return map;
}

export async function filterTopmostIds(
  dbOrTx: DbOrTx,
  scope: NodeScopeRef,
  folderIds: string[],
): Promise<string[]> {
  const unique = [...new Set(folderIds)];
  if (unique.length === 0) return [];
  const space = nodeSpaceSql(toSpaceScope(scope));
  const { rows } = await dbOrTx.execute<{ id: string }>(
    sql`WITH RECURSIVE up AS (
      SELECT id, "parentId", id AS "rootId", 0 AS depth FROM node WHERE id IN (${sqlTextList(unique)}) AND ${space.anchor}
      UNION ALL
      SELECT n.id, n."parentId", up."rootId", up.depth + 1 FROM node n JOIN up ON n.id = up."parentId" WHERE ${space.step} AND up.depth < ${MAX_TREE_DEPTH}
    ) SELECT id FROM node
      WHERE id IN (${sqlTextList(unique)}) AND ${space.anchor}
        AND id NOT IN (SELECT "rootId" FROM up WHERE depth > 0)`,
  );
  const topmost = new Set(rows.map((r) => r.id));
  return unique.filter((id) => topmost.has(id));
}

export const DEFAULT_SUBTREE_MAX_ROWS = 50_000;

/** Shared cap error for recursive subtree walks that materialize rows. */
export function subtreeTooLargeError(): ApiError {
  return new ApiError({
    code: "payload_too_large",
    message:
      "This folder subtree is too large to process in one operation. Narrow the selection or contact support.",
  });
}

/** Filters by space so cross-space ids cannot leak. Callers that pass an
 * explicit maxRows accept silent truncation; the default bound throws, so
 * an unbounded subtree can never materialize into memory unchecked. */
export async function scopedDescendantIds(
  dbOrTx: DbOrTx,
  scope: NodeScopeRef,
  rootIds: string[],
  maxRows?: number,
): Promise<string[]> {
  if (rootIds.length === 0) return [];
  const space = nodeSpaceSql(toSpaceScope(scope));
  const bounded = maxRows === undefined;
  const effectiveMax = maxRows ?? DEFAULT_SUBTREE_MAX_ROWS;
  const { rows } = await dbOrTx.execute<{ id: string }>(
    sql`WITH RECURSIVE down AS (
      SELECT id, 0 AS depth FROM node WHERE id IN (${sqlTextList(rootIds)}) AND ${space.anchor}
      UNION ALL
      SELECT n.id, d.depth + 1 FROM node n JOIN down d ON n."parentId" = d.id WHERE ${space.step} AND d.depth < ${MAX_TREE_DEPTH}
    ) SELECT id FROM down LIMIT ${effectiveMax + 1}`,
  );
  if (bounded && rows.length > DEFAULT_SUBTREE_MAX_ROWS) {
    throw subtreeTooLargeError();
  }
  return rows.slice(0, effectiveMax).map((r) => r.id);
}

export async function getNodeTagIdsByNode(
  dbOrTx: DbOrTx,
  nodeIds: string[],
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (nodeIds.length === 0) return map;
  const rows = await dbOrTx.query.nodeTag.findMany({
    columns: { nodeId: true, tagId: true },
    where: { nodeId: { in: nodeIds } },
  });
  for (const r of rows) {
    const list = map.get(r.nodeId) ?? [];
    list.push(r.tagId);
    map.set(r.nodeId, list);
  }
  return map;
}

export function nodeTaggedAnyOfSql(
  t: typeof node,
  tagIds?: readonly string[] | null,
): SQL | null {
  const rawIds = (tagIds ?? [])
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  const ids = rawIds.filter(isUuid);
  // Present-but-all-malformed narrows to nothing; absent means no filter.
  if (ids.length === 0) return rawIds.length > 0 ? sql`false` : null;
  return sql`EXISTS (
    SELECT 1 FROM "nodeTag" nt
    WHERE nt."nodeId" = ${t.id} AND nt."tagId" IN (${sqlTextList(ids)})
  )`;
}
