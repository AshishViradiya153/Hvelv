import { ApiError } from "@/lib/api/errors";

import "server-only";

import { eq, sql, type DbOrTx } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import {
  NodePlacementError,
  nodeScopeWhere,
  type NodeScope,
} from "@/features/content/server/nodes/ordering";
import { rowInScope } from "@/features/content/server/nodes/service/helpers/folderParent";
import { MAX_TREE_DEPTH } from "@/features/content/server/nodes/service/helpers/treeDepth";
import type { FolderDbStatus } from "@/lib/constants";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import { sqlTextList } from "@/lib/utils/sql";

import { NodeNameConflictError } from "./helpers/naming/nodeNameConflictError";

export function mapNodeWriteError(
  error: unknown,
): "conflict" | "invalid_placement" | null {
  if (error instanceof NodeNameConflictError) return "conflict";
  if (error instanceof NodePlacementError) return "invalid_placement";
  // Position unique collisions (stale neighbor reads) also surface as 23505.
  if (isUniqueViolation(error)) return "conflict";
  return null;
}

export const FOLDER_NAME_MESSAGE =
  'Folder name cannot contain /, \\, <, >, :, ", |, ?, *, or control characters';

/** Folder-name invariant for create/rename/bulk: path-derived flows
 *  (breadcrumbs, exports, ZIP layout) break on violations. */
export function isValidFolderName(trimmed: string): boolean {
  return !(
    trimmed.length > 255 ||
    trimmed === "." ||
    trimmed === ".." ||
    /[<>:"/\\|?*\p{Cc}]/u.test(trimmed)
  );
}

export class NodeRestoreMissingError extends ApiError {
  constructor(
    message = "Cannot restore: original parent folder is missing or not an active folder",
  ) {
    super({ code: "conflict", message });
    this.name = "NodeRestoreMissingError";
  }
}

export type NodeInput = {
  scope: NodeScope;
  nodeType: "FOLDER" | "DOCUMENT" | "SECTION";
  documentId?: string | null | undefined;
  parentId?: string | null | undefined;
  name: string;
  status?: FolderDbStatus | undefined;
  beforeNodeId?: string | null | undefined;
  afterNodeId?: string | null | undefined;
  intoSectionId?: string | null | undefined;
  actorId?: string | null | undefined;
  /** auto lets the DB index decide and retries a clash with a short id. */
  nameMode?: "reject" | "auto" | undefined;
};

export type MoveNodeInput = {
  nodeId: string;
  parentId: string | null;
  beforeNodeId?: string | null | undefined;
  /** "reject" surfaces name clashes as conflicts (REST mutations). */
  nameMode?: "reject" | "auto" | undefined;
  /** Bulk callers renumber the affected parents once afterwards. */
  deferRanks?: boolean | undefined;
};
/** Space predicate used by sibling/name checks; personal adds its owner. */
export function scopeWhere(scope: NodeScope) {
  return (t: typeof node) => nodeScopeWhere(t, scope);
}

async function isAncestorOf(
  tx: DbOrTx,
  ancestorId: string,
  nodeId: string,
): Promise<boolean> {
  const result = await tx.execute<{ depth: number }>(sql`WITH RECURSIVE up AS (
        SELECT id, "parentId", 0 AS depth FROM node WHERE id = ${nodeId}
        UNION ALL
        SELECT n.id, n."parentId", up.depth + 1 FROM node n JOIN up ON n.id = up."parentId"
        WHERE up.depth < ${MAX_TREE_DEPTH}
      ) SELECT EXISTS(SELECT 1 FROM up WHERE id = ${ancestorId}) AS exists`);
  const row = (
    result as {
      rows?:
        | Array<{
            exists?: boolean | undefined;
          }>
        | undefined;
    }
  ).rows?.[0];
  return Boolean(row?.exists ?? false);
}
/** Advisory sibling locks ignore trash: re-verify the parent under FOR UPDATE so the two linearize. */
export async function requireActiveFolderParent(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string,
): Promise<void> {
  const [parent] = await tx
    .select({
      id: node.id,
      nodeType: node.nodeType,
      spaceType: node.spaceType,
      status: node.status,
      dataRoomId: node.dataRoomId,
      organizationId: node.organizationId,
      ownerId: node.ownerId,
    })
    .from(node)
    .where(eq(node.id, parentId))
    .for("update")
    .limit(1);
  if (
    !parent ||
    parent.nodeType !== "FOLDER" ||
    parent.status !== "active" ||
    !rowInScope(scope, parent)
  ) {
    throw new ApiError({
      code: "not_found",
      message: "Parent folder not found or not active",
    });
  }
}
/** Depth of a node (root = 0), capped at MAX_TREE_DEPTH + 1. */
async function nodeDepth(tx: DbOrTx, nodeId: string): Promise<number> {
  const result = await tx.execute<{ depth: number }>(sql`WITH RECURSIVE up AS (
        SELECT id, "parentId", 0 AS depth FROM node WHERE id = ${nodeId}
        UNION ALL
        SELECT n.id, n."parentId", up.depth + 1 FROM node n JOIN up ON n.id = up."parentId"
        WHERE up.depth < ${MAX_TREE_DEPTH + 1}
      ) SELECT COALESCE(MAX(depth), 0) AS depth FROM up`);
  const rows = result.rows;
  return Number(rows[0]?.depth ?? 0);
}
/** Height of a subtree (leaf = 0), capped at MAX_TREE_DEPTH + 1. */
async function subtreeHeight(tx: DbOrTx, nodeId: string): Promise<number> {
  const result = await tx.execute<{
    depth: number;
  }>(sql`WITH RECURSIVE down AS (
        SELECT id, "parentId", 0 AS depth FROM node WHERE id = ${nodeId}
        UNION ALL
        SELECT n.id, n."parentId", down.depth + 1 FROM node n JOIN down ON n."parentId" = down.id
        WHERE down.depth < ${MAX_TREE_DEPTH + 1}
      ) SELECT COALESCE(MAX(depth), 0) AS depth FROM down`);
  const rows = result.rows;
  return Number(rows[0]?.depth ?? 0);
}
/** Batch form of the ancestor-depth walk: one seeded recursion resolves every
 *  parent's absolute depth instead of one CTE per parent. */
export async function loadParentDepths(
  tx: DbOrTx,
  parentIds: readonly string[],
): Promise<Map<string, number>> {
  const depths = new Map<string, number>();
  const ids = [...new Set(parentIds)];
  if (ids.length === 0) return depths;
  const result = await tx.execute<{ root: string; depth: number }>(
    sql`WITH RECURSIVE up AS (
        SELECT id, "parentId", id AS root, 0 AS depth FROM node WHERE id IN (${sqlTextList(ids)})
        UNION ALL
        SELECT n.id, n."parentId", up.root, up.depth + 1 FROM node n JOIN up ON n.id = up."parentId"
        WHERE up.depth < ${MAX_TREE_DEPTH + 1}
      ) SELECT root, COALESCE(MAX(depth), 0) AS depth FROM up GROUP BY root`,
  );
  // Missing ids keep the single-parent default (0): the caller asserts
  // existence separately.
  for (const id of ids) depths.set(id, 0);
  for (const row of result.rows) depths.set(row.root, Number(row.depth));
  return depths;
}
/** Writes that would push any node past MAX_TREE_DEPTH corrupt tree walks
 *  (they silently truncate at the cap), so reject them up front. */
export async function assertDepthWithinLimit(
  tx: DbOrTx,
  parentId: string | null,
  subtreeNodeId?: string | undefined,
): Promise<void> {
  if (!parentId) return;
  const parentDepth = await nodeDepth(tx, parentId);
  const height = subtreeNodeId ? await subtreeHeight(tx, subtreeNodeId) : 0;
  if (parentDepth + 1 + height > MAX_TREE_DEPTH) {
    throw new ApiError({
      code: "bad_request",
      message: `Folder nesting cannot exceed ${MAX_TREE_DEPTH} levels`,
    });
  }
}
/** Moving under itself or a descendant (maps to 400, never 500). */
export class NodeCycleError extends ApiError {
  constructor(message: string) {
    super({ code: "bad_request", message });
    this.name = "NodeCycleError";
  }
}
/** Ancestor/descendant arg order is intentional. */
export async function assertNoCycle(
  tx: DbOrTx,
  nodeId: string,
  newParentId: string | null,
): Promise<void> {
  if (newParentId === nodeId) {
    throw new NodeCycleError("Cannot move a node under itself");
  }
  if (!newParentId) return;
  // Ancestor/descendant arg order is intentional.
  if (await isAncestorOf(tx, nodeId, newParentId)) {
    throw new NodeCycleError("Cannot move a node under one of its descendants");
  }
}
