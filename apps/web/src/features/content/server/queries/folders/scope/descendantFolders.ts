import "server-only";

import { db, sql } from "@hvelv/db";

import { MAX_TREE_DEPTH } from "@/features/content/server/nodes/service/helpers/treeDepth";
import { nodeSpaceSql } from "@/features/content/server/queries/shared/scopeSql";
import { sqlTextList } from "@/lib/utils/sql";

/** Real trees stay well under this; also stops a parent cycle. */

export type FolderWalkScope =
  | {
      spaceType: "DATAROOM";
      dataRoomId: string;
      organizationId: string;
      ownerId?: string | undefined;
    }
  | { spaceType: "LIBRARY"; organizationId: string }
  | { spaceType: "PERSONAL"; organizationId: string; ownerId: string };

export type DescendantFolderRow = {
  id: string;
  parentId: string | null;
  name: string;
  updatedAt: Date | null;
  uploadedByViewerId: string | null;
};

/** Active folder subtree, root included. */
export async function descendantActiveFolders(
  rootId: string,
  scope: FolderWalkScope,
  maxRows?: number,
): Promise<DescendantFolderRow[]> {
  const space = nodeSpaceSql(scope);
  const limit = maxRows === undefined ? sql`` : sql` LIMIT ${maxRows}`;
  const { rows } = await db.execute<DescendantFolderRow>(
    sql`WITH RECURSIVE down AS (
      SELECT id, "parentId", name, "updatedAt", "uploadedByViewerId", 0 AS depth
      FROM node
      WHERE id = ${rootId}
        AND "organizationId" = ${scope.organizationId}
        AND ${space.anchor}
        AND "nodeType" = 'FOLDER'
        AND "status" = 'active'
      UNION ALL
      SELECT n.id, n."parentId", n.name, n."updatedAt", n."uploadedByViewerId",
        d.depth + 1
      FROM node n
      JOIN down d ON n."parentId" = d.id
      WHERE n."organizationId" = ${scope.organizationId}
        AND ${space.step}
        AND n."nodeType" = 'FOLDER'
        AND n."status" = 'active'
        AND d.depth < ${MAX_TREE_DEPTH}
    )
    SELECT id, "parentId", name, "updatedAt", "uploadedByViewerId" FROM down${limit}`,
  );
  return rows;
}

export async function descendantActiveRoomFolders(
  rootId: string,
  dataRoomId: string,
  organizationId: string,
  maxRows?: number,
): Promise<Array<{ id: string; parentId: string | null; name: string }>> {
  const rows = await descendantActiveFolders(
    rootId,
    {
      spaceType: "DATAROOM",
      dataRoomId,
      organizationId,
    },
    maxRows,
  );
  return rows.map((row) => ({
    id: row.id,
    parentId: row.parentId,
    name: row.name,
  }));
}

/** Ancestors of `startIds`, starts included. */
export async function activeFolderAncestors(
  startIds: string[],
  scope: FolderWalkScope,
): Promise<Map<string, { name: string; parentId: string | null }>> {
  const out = new Map<string, { name: string; parentId: string | null }>();
  const unique = [...new Set(startIds.filter((id) => id.length > 0))];
  if (unique.length === 0) return out;
  const space = nodeSpaceSql(scope);
  const { rows } = await db.execute<{
    id: string;
    parentId: string | null;
    name: string;
  }>(
    sql`WITH RECURSIVE up AS (
      SELECT id, "parentId", name, 0 AS depth
      FROM node
      WHERE id IN (${sqlTextList(unique)})
        AND "organizationId" = ${scope.organizationId}
        AND ${space.anchor}
        AND "nodeType" = 'FOLDER'
        AND "status" = 'active'
      UNION ALL
      SELECT n.id, n."parentId", n.name, u.depth + 1
      FROM node n
      JOIN up u ON n.id = u."parentId"
      WHERE n."organizationId" = ${scope.organizationId}
        AND ${space.step}
        AND n."nodeType" = 'FOLDER'
        AND n."status" = 'active'
        AND u.depth < ${MAX_TREE_DEPTH}
    )
    SELECT DISTINCT id, "parentId", name FROM up`,
  );
  for (const row of rows) {
    out.set(row.id, { name: row.name, parentId: row.parentId });
  }
  return out;
}
