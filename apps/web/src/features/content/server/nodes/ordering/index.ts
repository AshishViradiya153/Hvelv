import { ApiError } from "@/lib/api/errors";
import { defined } from "@/lib/defined";

import "server-only";

import { generateNKeysBetween } from "fractional-indexing";

import {
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  ne,
  sql,
  type DbOrTx,
  type SQL,
} from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { compareViewerItem } from "@/features/datarooms";
import { chunkArray } from "@/lib/async/mapWithConcurrency";
import { advisoryXactLock, advisoryXactLockMany } from "@/lib/db/advisoryLock";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

import { loadInsertBoundsBatch } from "./insertBoundsBatch";
import type { InsertBounds } from "./insertBoundsPlan";
import { planRankRebalance, type RankableSibling } from "./rankPlan";
import { nodeScopeKey, nodeScopeWhere, type NodeScope } from "./scope";

export { advisoryXactLock };
export { nodeScopeKey, nodeScopeWhere, type NodeScope } from "./scope";

/** Placement the tree rules refuse (400). */
export class NodePlacementError extends ApiError {
  constructor(message: string) {
    super({ code: "bad_request", message });
    this.name = "NodePlacementError";
  }
}
/** The siblings changed under a concurrent edit; the client must refresh. */
const STALE_SIBLINGS =
  "Item is no longer in this folder. Refresh and try again.";
const INTO_SECTION_ERR =
  "intoSectionId is not an active section sibling under the target parent";
type ScopedRow = {
  id: string;
  parentId: string | null;
  position: string;
  nodeType: string;
};
/** FI keys must compare byte-exact (JS / COLLATE "C"), not locale text order. */
function posGt(value: string): SQL {
  return sql`${node.position} collate "C" > ${value}`;
}
function posLt(value: string): SQL {
  return sql`${node.position} collate "C" < ${value}`;
}
function orderByPos(dir: "asc" | "desc"): SQL {
  return dir === "asc"
    ? sql`${node.position} collate "C" asc`
    : sql`${node.position} collate "C" desc`;
}
async function loadScopedActive(
  tx: DbOrTx,
  scope: NodeScope,
  id: string,
  nodeType?: "SECTION",
): Promise<ScopedRow | null> {
  const row = await tx.query.node.findFirst({
    columns: { id: true, parentId: true, position: true, nodeType: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, id),
          eq(t.status, "active"),
          nodeScopeWhere(t, scope),
          ...(nodeType ? [eq(t.nodeType, nodeType)] : []),
        ),
    },
  });
  return row ?? null;
}
export function isRankedNodeType(nodeType: string | null | undefined): boolean {
  return nodeType === "FOLDER" || nodeType === "DOCUMENT";
}
function nodeSiblingWhere(
  t: typeof node,
  scope: NodeScope,
  parentId: string | null,
): SQL {
  return andAll(
    nodeScopeWhere(t, scope),
    eq(t.status, "active"),
    parentId === null ? isNull(t.parentId) : eq(t.parentId, parentId),
  );
}
function nodeSiblingWhereRaw(
  scope: NodeScope,
  parentId: string | null,
): {
  RAW: (t: typeof node) => SQL;
} {
  return { RAW: (t) => nodeSiblingWhere(t, scope, parentId) };
}
async function siblingPos(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  extra: ((t: typeof node) => SQL) | undefined,
  dir: "asc" | "desc",
): Promise<string | null> {
  const cond = extra
    ? andAll(nodeSiblingWhere(node, scope, parentId), extra(node))
    : nodeSiblingWhere(node, scope, parentId);
  const rows = await tx
    .select({ position: node.position })
    .from(node)
    .where(cond)
    .orderBy(orderByPos(dir))
    .limit(1);
  return rows[0]?.position ?? null;
}
async function lastSiblingPos(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
): Promise<string | null> {
  return siblingPos(tx, scope, parentId, undefined, "desc");
}
async function posBefore(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  hi: string,
): Promise<string | null> {
  return siblingPos(tx, scope, parentId, () => posLt(hi), "desc");
}
/** One lock per parent, shared by FOLDER and DOCUMENT nodes. */
export async function lockNodeParent(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
): Promise<void> {
  await advisoryXactLock(
    tx,
    `node:${nodeScopeKey(scope)}:parent:${parentId ?? ""}`,
  );
}
export async function lockNodeParents(
  tx: DbOrTx,
  scope: NodeScope,
  parents: Array<string | null>,
): Promise<void> {
  const key = (p: string | null) =>
    `node:${nodeScopeKey(scope)}:parent:${p ?? ""}`;
  // One unnest round trip instead of one lock statement per parent; the
  // sorted key array preserves the canonical lock order.
  const orderedKeys = [...new Set(parents.map(key))].sort();
  await advisoryXactLockMany(tx, orderedKeys);
}
export async function appendKey(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
): Promise<string> {
  await lockNodeParent(tx, scope, parentId);
  const last = await lastSiblingPos(tx, scope, parentId);
  return defined(generateNKeysBetween(last, null, 1)[0]);
}
export async function keyBefore(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  beforeId: string | null,
): Promise<string> {
  await lockNodeParent(tx, scope, parentId);
  if (!beforeId) {
    return appendKey(tx, scope, parentId);
  }
  const before = await loadScopedActive(tx, scope, beforeId);
  if (!before || (before.parentId ?? null) !== (parentId ?? null)) {
    throw new NodePlacementError(
      "beforeNodeId is not an active sibling under the target parent",
    );
  }
  const prev = await posBefore(tx, scope, parentId, before.position);
  return defined(generateNKeysBetween(prev, before.position, 1)[0]);
}
async function keyAfter(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  afterId: string | null,
): Promise<string> {
  await lockNodeParent(tx, scope, parentId);
  if (!afterId) {
    return appendKey(tx, scope, parentId);
  }
  const after = await loadScopedActive(tx, scope, afterId);
  if (!after || (after.parentId ?? null) !== (parentId ?? null)) {
    throw new NodePlacementError(
      "afterNodeId is not an active sibling under the target parent",
    );
  }
  const next = await siblingPos(
    tx,
    scope,
    parentId,
    () => posGt(after.position),
    "asc",
  );
  return defined(generateNKeysBetween(after.position, next, 1)[0]);
}
export async function keyAfterForCreate(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  afterId: string,
  creatingNodeType: "SECTION" | "FOLDER" | "DOCUMENT",
): Promise<string> {
  if (creatingNodeType === "SECTION") {
    const after = await loadScopedActive(tx, scope, afterId);
    if (
      after &&
      after.nodeType === "SECTION" &&
      (after.parentId ?? null) === (parentId ?? null)
    ) {
      return keyIntoSection(tx, scope, parentId, afterId);
    }
  }
  return keyAfter(tx, scope, parentId, afterId);
}
/** Unsectioned prefix by default; `intoSectionId` targets that section's group end. */
async function insertBounds(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  intoSectionId?: string | null,
): Promise<InsertBounds> {
  if (intoSectionId) {
    const section = await loadScopedActive(tx, scope, intoSectionId, "SECTION");
    if (!section || (section.parentId ?? null) !== (parentId ?? null)) {
      throw new NodePlacementError(INTO_SECTION_ERR);
    }
    const nextSection = await siblingPos(
      tx,
      scope,
      parentId,
      (t) => andAll(eq(t.nodeType, "SECTION"), posGt(section.position)),
      "asc",
    );
    if (!nextSection) {
      return { lo: await lastSiblingPos(tx, scope, parentId), hi: null };
    }
    return {
      lo: await posBefore(tx, scope, parentId, nextSection),
      hi: nextSection,
    };
  }
  const firstSection = await siblingPos(
    tx,
    scope,
    parentId,
    (t) => eq(t.nodeType, "SECTION"),
    "asc",
  );
  if (!firstSection) {
    return { lo: await lastSiblingPos(tx, scope, parentId), hi: null };
  }
  return {
    lo: await posBefore(tx, scope, parentId, firstSection),
    hi: firstSection,
  };
}
export async function keyUnsectioned(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
): Promise<string> {
  await lockNodeParent(tx, scope, parentId);
  const { lo, hi } = await insertBounds(tx, scope, parentId);
  return defined(generateNKeysBetween(lo, hi, 1)[0]);
}
export async function keyIntoSection(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  sectionId: string,
): Promise<string> {
  await lockNodeParent(tx, scope, parentId);
  const { lo, hi } = await insertBounds(tx, scope, parentId, sectionId);
  return defined(generateNKeysBetween(lo, hi, 1)[0]);
}
/** Max fractional-key length before a parent self-compacts. */
const MAX_KEY_LEN = 16;
function needsCompact(positions: string[]): boolean {
  return positions.some((p) => p.length > MAX_KEY_LEN);
}
export async function maybeCompact(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  freshKeys: string[],
): Promise<boolean> {
  if (!needsCompact(freshKeys)) return false;
  await compactParent(tx, scope, parentId);
  return true;
}
function rankedBeforeWhere(
  t: typeof node,
  scope: NodeScope,
  parentId: string | null,
  position: string,
  excludeId?: string,
): SQL {
  return andAll(
    nodeSiblingWhere(t, scope, parentId),
    ne(t.nodeType, "SECTION"),
    posLt(position),
    ...(excludeId ? [ne(t.id, excludeId)] : []),
  );
}
/** Predecessor's stored rank + 1 (index seek); COUNT fallback when ranks are missing. */
async function rankAt(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  position: string,
  opts?: {
    excludeId?: string | undefined;
  },
): Promise<number> {
  if (scope.spaceType !== "DATAROOM") return 0;
  const readPrevRank = () =>
    tx
      .select({ indexNumber: node.indexNumber })
      .from(node)
      .where(
        rankedBeforeWhere(node, scope, parentId, position, opts?.excludeId),
      )
      .orderBy(orderByPos("desc"))
      .limit(1)
      .then((rows) => rows[0]);
  const prev = await readPrevRank();
  if (!prev) return 1;
  if (prev.indexNumber != null) return prev.indexNumber + 1;
  await compactParent(tx, scope, parentId);
  const repaired = await readPrevRank();
  return (repaired?.indexNumber ?? 0) + 1;
}
/** One range UPDATE: ranked siblings matching the bound get `indexNumber + delta`. */
async function shiftRanks(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  delta: number,
  opts?: {
    afterPosition?: string | undefined;
    afterIndex?: number | undefined;
    excludeId?: string | undefined;
  },
): Promise<void> {
  if (scope.spaceType !== "DATAROOM" || delta === 0) return;
  const cond = andAll(
    nodeSiblingWhere(node, scope, parentId),
    ne(node.nodeType, "SECTION"),
    isNotNull(node.indexNumber),
    ...(opts?.afterPosition !== undefined ? [posGt(opts.afterPosition)] : []),
    ...(opts?.afterIndex !== undefined
      ? [gt(node.indexNumber, opts.afterIndex)]
      : []),
    ...(opts?.excludeId ? [ne(node.id, opts.excludeId)] : []),
  );
  await tx.execute(sql`UPDATE "node" SET
        "indexNumber" = "node"."indexNumber" + ${delta},
        "updatedAt" = now()
      WHERE ${cond}`);
}
export async function closeRank(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  oldRank: number | null | undefined,
  excludeId?: string,
): Promise<void> {
  if (oldRank == null) return;
  await shiftRanks(tx, scope, parentId, -1, {
    afterIndex: oldRank,
    excludeId,
  });
}
async function writeRanks(
  tx: DbOrTx,
  rows: Array<{
    id: string;
    indexNumber: number;
  }>,
): Promise<void> {
  if (rows.length === 0) return;
  for (const chunk of chunkArray(rows, 1000)) {
    const values = sql.join(
      chunk.map((r) => sql`(${r.id}::uuid, ${r.indexNumber}::integer)`),
      sql`, `,
    );
    await tx.execute(sql`UPDATE "node" SET
          "indexNumber" = v."indexNumber",
          "updatedAt" = now()
        FROM (VALUES ${values}) AS v("id", "indexNumber")
        WHERE "node"."id" = v."id"`);
  }
}

/** Renumber the affected parents once after a bulk operation instead of one
 *  range UPDATE per item. `indexNumber` is a display ordinal; `position`
 *  stays the ordering key, so closing every gap keeps the list identical. */
export async function rebalanceRanks(
  tx: DbOrTx,
  scope: NodeScope,
  parentIds: readonly (string | null)[],
): Promise<void> {
  if (scope.spaceType !== "DATAROOM") return;
  const parents = [...new Set(parentIds)];
  if (parents.length === 0) return;
  const ids = parents.filter((parent): parent is string => parent !== null);
  const rows = await tx.query.node.findMany({
    columns: { id: true, parentId: true, position: true, indexNumber: true },
    where: {
      RAW: (t) =>
        andAll(
          nodeScopeWhere(t, scope),
          eq(t.status, "active"),
          ne(t.nodeType, "SECTION"),
          orAll(
            ...(ids.length > 0 ? [inArray(t.parentId, ids)] : []),
            ...(parents.includes(null) ? [isNull(t.parentId)] : []),
          ),
        ),
    },
  });
  const byParent = new Map<string, RankableSibling[]>();
  for (const row of rows) {
    const key = row.parentId ?? "";
    const siblings = byParent.get(key) ?? [];
    siblings.push(row);
    byParent.set(key, siblings);
  }
  const changed: Array<{ id: string; indexNumber: number }> = [];
  for (const siblings of byParent.values()) {
    const current = new Map(siblings.map((row) => [row.id, row.indexNumber]));
    for (const [id, indexNumber] of planRankRebalance(siblings)) {
      if (current.get(id) !== indexNumber) changed.push({ id, indexNumber });
    }
  }
  await writeRanks(tx, changed);
}
export async function assignInsertedRanks(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  placed: Array<{
    id: string;
    position: string;
  }>,
): Promise<void> {
  if (scope.spaceType !== "DATAROOM" || placed.length === 0) return;
  const ordered = [...placed].sort((a, b) =>
    a.position < b.position ? -1 : a.position > b.position ? 1 : 0,
  );
  const firstPosition = defined(ordered[0]).position;
  const start = await rankAt(tx, scope, parentId, firstPosition);
  // Shift after the FIRST inserted position so siblings between inserts move
  // too, avoiding rank collisions.
  await shiftRanks(tx, scope, parentId, ordered.length, {
    afterPosition: firstPosition,
  });
  await writeRanks(
    tx,
    ordered.map((row, i) => ({ id: row.id, indexNumber: start + i })),
  );
}
/** Same-parent or cross-parent rank splice after the row's position is written. */
export async function respliceRank(
  tx: DbOrTx,
  scope: NodeScope,
  destParent: string | null,
  input: {
    id: string;
    position: string;
    oldRank: number | null | undefined;
    sourceParent: string | null;
    compacted: boolean;
    ranked: boolean;
  },
): Promise<void> {
  if (scope.spaceType !== "DATAROOM") return;
  const same = (input.sourceParent ?? null) === (destParent ?? null);
  if (!same) {
    await closeRank(tx, scope, input.sourceParent, input.oldRank);
  }
  if (input.compacted || !input.ranked) return;
  if (same) {
    await closeRank(tx, scope, destParent, input.oldRank, input.id);
  }
  const start = await rankAt(tx, scope, destParent, input.position, {
    excludeId: input.id,
  });
  await shiftRanks(tx, scope, destParent, 1, {
    afterPosition: input.position,
    excludeId: input.id,
  });
  await writeRanks(tx, [{ id: input.id, indexNumber: start }]);
}
/** Fresh key placing activeId at overId's slot, reading only active/over/one neighbor (pagination-safe). */
export type SiblingMovePlan = {
  position: string;
  nodeType: "SECTION" | "FOLDER" | "DOCUMENT";
  indexNumber: number | null;
};
export async function planSiblingMove(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
  activeId: string,
  overId: string,
): Promise<SiblingMovePlan> {
  await lockNodeParent(tx, scope, parentId);
  if (activeId === overId)
    throw new ApiError({
      code: "bad_request",
      message: "An item cannot be moved onto itself",
    });
  const active = await tx.query.node.findFirst({
    columns: {
      id: true,
      position: true,
      parentId: true,
      nodeType: true,
      indexNumber: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, activeId),
          eq(t.status, "active"),
          nodeScopeWhere(t, scope),
        ),
    },
  });
  const over = await tx.query.node.findFirst({
    columns: { id: true, position: true, parentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, overId),
          eq(t.status, "active"),
          nodeScopeWhere(t, scope),
        ),
    },
  });
  if (!active || (active.parentId ?? null) !== parentId) {
    throw new ApiError({ code: "bad_request", message: STALE_SIBLINGS });
  }
  if (!over || (over.parentId ?? null) !== parentId) {
    throw new ApiError({ code: "bad_request", message: STALE_SIBLINGS });
  }
  if (active.position === over.position) {
    throw new ApiError({ code: "bad_request", message: STALE_SIBLINGS });
  }
  const position =
    active.position < over.position
      ? // Moving down: insert between over and its successor.
        defined(
          generateNKeysBetween(
            over.position,
            await siblingPos(
              tx,
              scope,
              parentId,
              () => posGt(over.position),
              "asc",
            ),
            1,
          )[0],
        ) // Moving up: insert between over's predecessor and over.
      : defined(
          generateNKeysBetween(
            await posBefore(tx, scope, parentId, over.position),
            over.position,
            1,
          )[0],
        );
  return {
    position,
    nodeType: active.nodeType,
    indexNumber: active.indexNumber ?? null,
  };
}
/** Order-preserving full rewrite of one parent (rare self-heal / bulk resort). */
async function compactParent(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string | null,
): Promise<void> {
  await lockNodeParent(tx, scope, parentId);
  const siblings = await tx.query.node.findMany({
    columns: { id: true, position: true },
    where: nodeSiblingWhereRaw(scope, parentId),
    orderBy: { position: "asc" },
  });
  if (siblings.length === 0) return;
  // id tie-break matches contentNodes readers (positions UNIQUE when active).
  const orderedIds = siblings
    .slice()
    .sort((a, b) => compareViewerItem(a, b))
    .map((s) => s.id);
  await assignOrder(tx, scope, orderedIds);
}
/** Temp key outside the FI alphabet (PG unique isn't deferrable). */
const TEMP_PREFIX = "\u0001";
function tempKey(index: number): string {
  return `${TEMP_PREFIX}${index.toString(36)}`;
}
/** Two-phase full assign (temp → final). Compaction primitive only. */
async function assignOrder(
  tx: DbOrTx,
  scope: NodeScope,
  orderedNodeIds: string[],
): Promise<void> {
  if (orderedNodeIds.length === 0) return;
  const keys = generateNKeysBetween(null, null, orderedNodeIds.length);
  const isRoom = scope.spaceType === "DATAROOM";
  // SECTION keeps FI position; indexNumber stays null.
  const typed = await tx.query.node.findMany({
    columns: { id: true, nodeType: true },
    where: { RAW: (t) => inArray(t.id, orderedNodeIds) },
  });
  const typeById = new Map(typed.map((n) => [n.id, n.nodeType]));
  const runUpdate = async (
    rows: Array<{
      id: string;
      position: string;
      indexNumber: number | null;
    }>,
  ): Promise<void> => {
    for (const chunk of chunkArray(rows, 1000)) {
      const values = sql.join(
        chunk.map(
          (r) =>
            sql`(${r.id}::uuid, ${r.position}::text, ${r.indexNumber}::integer)`,
        ),
        sql`, `,
      );
      await tx.execute(sql`UPDATE "node" SET
            "position" = v."position",
            "indexNumber" = v."indexNumber",
            "updatedAt" = now()
          FROM (VALUES ${values}) AS v("id", "position", "indexNumber")
          WHERE "node"."id" = v."id"`);
    }
  };
  await runUpdate(
    orderedNodeIds.map((id, i) => ({
      id,
      position: tempKey(i),
      indexNumber: null,
    })),
  );
  let rank = 0;
  await runUpdate(
    orderedNodeIds.map((id, i) => {
      const ranked = isRoom && isRankedNodeType(typeById.get(id));
      return {
        id,
        position: defined(keys[i]),
        indexNumber: ranked ? ++rank : null,
      };
    }),
  );
}
/** Caller holds the parent locks. */
export async function batchKeys(
  tx: DbOrTx,
  scope: NodeScope,
  countsByParent: Map<string | null, number>,
  opts?: {
    intoSectionId?: string | null | undefined;
  },
): Promise<Map<string | null, string[]>> {
  const out = new Map<string | null, string[]>();
  const parents = [...countsByParent.entries()].filter(([, n]) => n > 0);
  if (parents.length === 0) return out;
  let sectionParent: string | null | undefined;
  let sectionPosition: string | null = null;
  if (opts?.intoSectionId) {
    const section = await loadScopedActive(
      tx,
      scope,
      opts.intoSectionId,
      "SECTION",
    );
    if (!section) {
      throw new NodePlacementError(INTO_SECTION_ERR);
    }
    sectionParent = section.parentId ?? null;
    sectionPosition = section.position;
  }
  const parentIds = parents
    .map(([parent]) => parent)
    .filter((parent): parent is string => parent !== null);
  const bounds = await loadInsertBoundsBatch(
    tx,
    scope,
    parentIds,
    sectionPosition,
  );
  for (const [parent, count] of parents) {
    if (opts?.intoSectionId && sectionParent !== parent) {
      throw new NodePlacementError(INTO_SECTION_ERR);
    }
    const { lo, hi } =
      parent === null
        ? await insertBounds(tx, scope, null, opts?.intoSectionId ?? null)
        : defined(bounds.get(parent));
    out.set(parent, generateNKeysBetween(lo, hi, count));
  }
  return out;
}
