import "server-only";

import { sql, type DbOrTx } from "@hvelv/db";

import {
  DEFAULT_SUBTREE_MAX_ROWS,
  subtreeTooLargeError,
} from "@/features/content/server/nodes/service/helpers/queries";
import { MAX_TREE_DEPTH } from "@/features/content/server/nodes/service/helpers/treeDepth";
import { sqlTextList } from "@/lib/utils/sql";

export type PlacementSpace =
  | { spaceType: "LIBRARY"; organizationId: string }
  | { spaceType: "DATAROOM"; organizationId: string; dataRoomId: string }
  | { spaceType: "PERSONAL"; organizationId: string; ownerId: string };

export type SubtreeDocuments = {
  /** The trashed placements a restore re-activates. */
  trashedPlacementIds: string[];
  /** Distinct documents behind those trashed placements (cap accounting). */
  trashedDocumentIds: string[];
  /** Every document the subtree holds, trashed or not. */
  documentIds: string[];
};

/** Whole subtree under the folder roots: a restore walks all descendants, not just direct children.
 *  Defaults to the shared subtree row cap (throws past it); an explicit
 *  maxRows accepts silent truncation. */
export async function subtreeDocuments(
  dbOrTx: DbOrTx,
  params: {
    space: PlacementSpace;
    rootFolderIds: string[];
    maxRows?: number | undefined;
  },
): Promise<SubtreeDocuments> {
  const { space, rootFolderIds } = params;
  if (rootFolderIds.length === 0) {
    return { trashedPlacementIds: [], trashedDocumentIds: [], documentIds: [] };
  }
  const bounded = params.maxRows === undefined;
  const effectiveMax = params.maxRows ?? DEFAULT_SUBTREE_MAX_ROWS;

  const scopeFilter =
    space.spaceType === "DATAROOM"
      ? sql`n."dataRoomId" = ${space.dataRoomId}`
      : space.spaceType === "PERSONAL"
        ? sql`n."organizationId" = ${space.organizationId} AND n."ownerId" = ${space.ownerId}`
        : sql`n."organizationId" = ${space.organizationId}`;

  const { rows } = await dbOrTx.execute<{
    id: string;
    documentId: string;
    status: string;
  }>(sql`WITH RECURSIVE down AS (
        SELECT n.id, 0 AS depth FROM node n
        WHERE n.id IN (${sqlTextList(rootFolderIds)})
          AND n."spaceType" = ${space.spaceType}
          AND ${scopeFilter}
        UNION ALL
        SELECT n.id, d.depth + 1 FROM node n JOIN down d ON n."parentId" = d.id
        WHERE n."spaceType" = ${space.spaceType}
          AND ${scopeFilter}
          AND d.depth < ${MAX_TREE_DEPTH}
      )
      SELECT n.id, n."documentId", n."status" FROM down d JOIN node n ON n.id = d.id
      WHERE n."nodeType" = 'DOCUMENT'
        AND n."documentId" IS NOT NULL
      LIMIT ${effectiveMax + 1}`);

  if (bounded && rows.length > DEFAULT_SUBTREE_MAX_ROWS) {
    throw subtreeTooLargeError();
  }
  const cappedRows = rows.slice(0, effectiveMax);

  return {
    trashedPlacementIds: cappedRows
      .filter((row) => row.status === "trashed")
      .map((row) => row.id),
    trashedDocumentIds: [
      ...new Set(
        cappedRows
          .filter((row) => row.status === "trashed")
          .map((row) => row.documentId),
      ),
    ],
    documentIds: [...new Set(cappedRows.map((row) => row.documentId))],
  };
}
