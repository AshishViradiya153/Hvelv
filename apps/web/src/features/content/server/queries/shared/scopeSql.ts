import "server-only";

import { eq, isNull, sql, type SQL, type SQLWrapper } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { MAX_TREE_DEPTH } from "@/features/content/server/nodes/service/helpers/treeDepth";
import type { FolderDbStatus } from "@/lib/constants";
import { andAll } from "@/lib/db/sqlPredicates";

/** Folder traversal ignores folder status (the outer query filters rows), so deleted items inside
 * active folders — and vice versa — still anchor correctly. */
export function subtreeScopeSql(
  parentCol: SQLWrapper,
  openFolderId: string,
  organizationId: string,
): SQL {
  if (!organizationId) {
    throw new Error("subtreeScopeSql requires organizationId");
  }
  const orgAnchor = sql`AND "organizationId" = ${organizationId}`;
  const orgStep = sql`AND n."organizationId" = ${organizationId}`;
  return sql`${parentCol} IN (
    WITH RECURSIVE down AS (
      SELECT id, 0 AS depth FROM node
      WHERE id = ${openFolderId} AND "nodeType" = 'FOLDER' ${orgAnchor}
      UNION ALL
      SELECT n.id, d.depth + 1 FROM node n
      JOIN down d ON n."parentId" = d.id
      WHERE n."nodeType" = 'FOLDER' ${orgStep}
        AND d.depth < ${MAX_TREE_DEPTH}
    )
    SELECT id FROM down
  )`;
}

export type NodeSpaceScope =
  | {
      spaceType: "LIBRARY";
      organizationId: string;
      ownerId?: string | undefined;
    }
  | {
      spaceType: "DATAROOM";
      dataRoomId: string;
      organizationId?: string | undefined;
      ownerId?: string | undefined;
    }
  | { spaceType: "PERSONAL"; organizationId: string; ownerId: string };

export function nodeSpaceSql(scope: NodeSpaceScope): {
  anchor: SQL;
  step: SQL;
} {
  if (scope.spaceType === "DATAROOM") {
    const ownerCond = scope.ownerId
      ? sql` AND "ownerId" = ${scope.ownerId}`
      : sql``;
    const ownerStepCond = scope.ownerId
      ? sql` AND n."ownerId" = ${scope.ownerId}`
      : sql``;
    const orgCond = scope.organizationId
      ? sql` AND "organizationId" = ${scope.organizationId}`
      : sql``;
    const orgStepCond = scope.organizationId
      ? sql` AND n."organizationId" = ${scope.organizationId}`
      : sql``;
    return {
      anchor: sql`"dataRoomId" = ${scope.dataRoomId} AND "spaceType" = 'DATAROOM'${ownerCond}${orgCond}`,
      step: sql`n."dataRoomId" = ${scope.dataRoomId} AND n."spaceType" = 'DATAROOM'${ownerStepCond}${orgStepCond}`,
    };
  }
  if (!scope.organizationId) {
    throw new Error(`nodeSpaceSql ${scope.spaceType} requires organizationId`);
  }
  if (scope.spaceType === "PERSONAL") {
    return {
      anchor: sql`"organizationId" = ${scope.organizationId} AND "spaceType" = 'PERSONAL' AND "ownerId" = ${scope.ownerId}`,
      step: sql`n."organizationId" = ${scope.organizationId} AND n."spaceType" = 'PERSONAL' AND n."ownerId" = ${scope.ownerId}`,
    };
  }
  const ownerCond = scope.ownerId
    ? sql` AND "ownerId" = ${scope.ownerId}`
    : sql``;
  const ownerStepCond = scope.ownerId
    ? sql` AND n."ownerId" = ${scope.ownerId}`
    : sql``;
  return {
    anchor: sql`"organizationId" = ${scope.organizationId} AND "spaceType" = 'LIBRARY'${ownerCond}`,
    step: sql`n."organizationId" = ${scope.organizationId} AND n."spaceType" = 'LIBRARY'${ownerStepCond}`,
  };
}

type NodeSpace = "LIBRARY" | "DATAROOM" | "PERSONAL";
type NodeTypeFilter = "FOLDER" | "DOCUMENT" | "ANY";

export type NodeScopePrefixArgs = {
  space: NodeSpace;
  organizationId?: string | undefined;
  dataRoomId?: string | undefined;
  ownerId?: string | undefined;
  nodeType?: NodeTypeFilter | undefined;
  status: FolderDbStatus;
  parentId?: string | null | undefined;
  /** Pass RQB-aliased `t` here inside `RAW: (t) =>` callbacks. */
  table?: typeof node | undefined;
};

export function nodeScopePrefix(args: NodeScopePrefixArgs): SQL {
  const table = args.table ?? node;
  const conds: SQL[] = [];
  if (args.space === "LIBRARY" || args.space === "PERSONAL") {
    if (!args.organizationId) {
      throw new Error(`nodeScopePrefix ${args.space} requires organizationId`);
    }
    conds.push(eq(table.organizationId, args.organizationId));
    conds.push(eq(table.spaceType, args.space));
    if (args.space === "LIBRARY" && args.ownerId) {
      conds.push(eq(table.ownerId, args.ownerId));
    }
    if (args.space === "PERSONAL") {
      if (!args.ownerId) {
        throw new Error("nodeScopePrefix PERSONAL requires ownerId");
      }
      conds.push(eq(table.ownerId, args.ownerId));
    }
  } else {
    if (!args.dataRoomId) {
      throw new Error("nodeScopePrefix DATAROOM requires dataRoomId");
    }
    conds.push(eq(table.dataRoomId, args.dataRoomId));
    conds.push(eq(table.spaceType, "DATAROOM"));
    if (args.organizationId) {
      conds.push(eq(table.organizationId, args.organizationId));
    }
    if (args.ownerId) {
      conds.push(eq(table.ownerId, args.ownerId));
    }
  }
  if (args.nodeType && args.nodeType !== "ANY") {
    conds.push(eq(table.nodeType, args.nodeType));
  }
  conds.push(eq(table.status, args.status));
  if (args.parentId !== undefined) {
    conds.push(
      args.parentId === null
        ? isNull(table.parentId)
        : eq(table.parentId, args.parentId),
    );
  }
  // `status` plus the space predicate above are always pushed, so this can
  // never be empty — and must never degrade to "no scope filter".
  return andAll(...conds);
}
