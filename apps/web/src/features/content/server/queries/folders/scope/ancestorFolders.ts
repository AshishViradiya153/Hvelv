import "server-only";

import { db, sql } from "@hvelv/db";

import { MAX_TREE_DEPTH } from "@/features/content/server/nodes/service/helpers/treeDepth";
import {
  nodeSpaceSql,
  type NodeSpaceScope,
} from "@/features/content/server/queries/shared/scopeSql";
import type { FolderDbStatus } from "@/lib/constants/content";

/** Matches real folder trees; also bounds a corrupted parent cycle. */

type AncestorScope = NodeSpaceScope;

/** Root → current. Scope filters `node` in both CTE arms, not the output. */
export async function ancestorFolderRows(
  folderId: string,
  scope: AncestorScope,
  status: FolderDbStatus,
): Promise<Array<{ id: string; name: string }>> {
  const space = nodeSpaceSql(scope);

  const { rows } = await db.execute<{ id: string; name: string }>(
    sql`WITH RECURSIVE up AS (
      SELECT id, "parentId", name, 0 AS depth
      FROM node
      WHERE id = ${folderId}
        AND ${space.anchor}
        AND "nodeType" = 'FOLDER'
        AND "status" = ${status}
      UNION ALL
      SELECT n.id, n."parentId", n.name, u.depth + 1
      FROM node n
      JOIN up u ON n.id = u."parentId"
      WHERE ${space.step}
        AND n."nodeType" = 'FOLDER'
        AND n."status" = ${status}
        AND u.depth < ${MAX_TREE_DEPTH}
    )
    SELECT id, name FROM up
    ORDER BY depth DESC`,
  );
  return rows;
}

export function crumbsWithHome(
  ancestors: Array<{ id: string; name: string }>,
): Array<{ id: string | null; name: string }> {
  return [
    { id: null, name: "Home" },
    ...ancestors.map((a) => ({ id: a.id, name: a.name })),
  ];
}
