import { defined } from "@/lib/defined";

import "server-only";

import { generateNKeysBetween } from "fractional-indexing";

import { count, eq, isNull, sql, type DbOrTx, type SQL } from "@hvelv/db";
import { dataRoomBoardItem } from "@hvelv/db/schema";

import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { andAll } from "@/lib/db/sqlPredicates";

// Fractional ordering (mirrors nodes/ordering). Byte-compared keys: one write per move.
export type BoardOrderScope =
  | {
      kind: "section";
      dataRoomId: string;
      sectionId: string | null;
    }
  | {
      kind: "subtasks";
      dataRoomId: string;
      parentItemId: string;
    };
export class BoardOrderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BoardOrderError";
  }
}
function scopeKey(scope: BoardOrderScope): string {
  return scope.kind === "section"
    ? `board:${scope.dataRoomId}:section:${scope.sectionId ?? ""}`
    : `board:${scope.dataRoomId}:parent:${scope.parentItemId}`;
}
async function lockBoardScope(
  tx: DbOrTx,
  scope: BoardOrderScope,
): Promise<void> {
  await advisoryXactLock(tx, scopeKey(scope));
}
function scopeWhere(t: typeof dataRoomBoardItem, scope: BoardOrderScope): SQL {
  return andAll(
    eq(t.dataRoomId, scope.dataRoomId),
    isNull(t.archivedAt),
    scope.kind === "section"
      ? andAll(
          isNull(t.parentItemId),
          scope.sectionId === null
            ? isNull(t.sectionId)
            : eq(t.sectionId, scope.sectionId),
        )
      : eq(t.parentItemId, scope.parentItemId),
  );
}
function orderByKeyAsc(): SQL {
  return sql`${dataRoomBoardItem.orderIndex} collate "C" asc`;
}
/** Max fractional-key length before a scope self-compacts (mirrors node ordering). */
const MAX_KEY_LEN = 16;
function needsCompact(keys: string[]): boolean {
  return keys.some((key) => key.length > MAX_KEY_LEN);
}
/** Caller holds the scope lock; orderIndex has no unique constraint. */
async function compactScope(tx: DbOrTx, orderedIds: string[]): Promise<void> {
  if (orderedIds.length === 0) return;
  const keys = generateNKeysBetween(null, null, orderedIds.length);
  const values = sql.join(
    orderedIds.map((id, i) => sql`(${id}::uuid, ${defined(keys[i])}::text)`),
    sql`, `,
  );
  await tx.execute(sql`UPDATE "dataRoomBoardItem" SET
        "orderIndex" = v."orderIndex",
        "updatedAt" = now()
      FROM (VALUES ${values}) AS v("id", "orderIndex")
      WHERE "dataRoomBoardItem"."id" = v."id"`);
}
async function siblingKeys(
  tx: DbOrTx,
  scope: BoardOrderScope,
): Promise<
  Array<{
    id: string;
    orderIndex: string;
  }>
> {
  return tx
    .select({
      id: dataRoomBoardItem.id,
      orderIndex: dataRoomBoardItem.orderIndex,
    })
    .from(dataRoomBoardItem)
    .where(scopeWhere(dataRoomBoardItem, scope))
    .orderBy(orderByKeyAsc());
}
export async function appendBoardKey(
  tx: DbOrTx,
  scope: BoardOrderScope,
): Promise<string> {
  await lockBoardScope(tx, scope);
  let siblings = await siblingKeys(tx, scope);
  if (needsCompact(siblings.map((sibling) => sibling.orderIndex))) {
    await compactScope(
      tx,
      siblings.map((sibling) => sibling.id),
    );
    siblings = await siblingKeys(tx, scope);
  }
  const last = siblings[siblings.length - 1]?.orderIndex ?? null;
  return defined(generateNKeysBetween(last, null, 1)[0]);
}
type BoardSibling = { id: string; orderIndex: string };

/** Resolve the insert window; throws when the task or the drop target left the scope. */
function insertWindow(
  siblings: BoardSibling[],
  activeId: string,
  overId: string,
  placeBefore: boolean,
): {
  rest: BoardSibling[];
  insertPos: number;
  lo: string | null;
  hi: string | null;
} {
  const rest = siblings.filter((sibling) => sibling.id !== activeId);
  if (rest.length === siblings.length) {
    throw new BoardOrderError("Task is no longer in this scope.");
  }
  const overPos = rest.findIndex((sibling) => sibling.id === overId);
  if (overPos === -1) {
    throw new BoardOrderError("Task is no longer in this scope.");
  }
  const insertPos = placeBefore ? overPos : overPos + 1;
  return {
    rest,
    insertPos,
    lo: rest[insertPos - 1]?.orderIndex ?? null,
    hi: rest[insertPos]?.orderIndex ?? null,
  };
}

export async function insertBoardKey(
  tx: DbOrTx,
  scope: BoardOrderScope,
  activeId: string,
  overId: string,
  placeBefore: boolean,
): Promise<void> {
  await lockBoardScope(tx, scope);
  let siblings = await siblingKeys(tx, scope);
  let window = insertWindow(siblings, activeId, overId, placeBefore);
  if (window.lo !== null && window.lo === window.hi) {
    // orderIndex is not unique and a restore can collide with a key assigned
    // meanwhile; compact once so the window has distinct bounds.
    await compactScope(
      tx,
      siblings.map((sibling) => sibling.id),
    );
    siblings = await siblingKeys(tx, scope);
    window = insertWindow(siblings, activeId, overId, placeBefore);
  }
  const { rest, insertPos, lo, hi } = window;
  if (lo !== null && lo === hi) {
    throw new BoardOrderError(
      "Task order could not be resolved. Refresh and try again.",
    );
  }
  const orderIndex = defined(generateNKeysBetween(lo, hi, 1)[0]);
  await tx
    .update(dataRoomBoardItem)
    .set({ orderIndex, updatedAt: new Date() })
    .where(eq(dataRoomBoardItem.id, activeId));

  if (
    needsCompact([...rest.map((sibling) => sibling.orderIndex), orderIndex])
  ) {
    await compactScope(tx, [
      ...rest.slice(0, insertPos).map((sibling) => sibling.id),
      activeId,
      ...rest.slice(insertPos).map((sibling) => sibling.id),
    ]);
  }
}

/** Re-key a deleted section's top-level tasks into General's order scope (keys compare per scope). */
export async function mergeSectionTasksIntoGeneral(
  tx: DbOrTx,
  dataRoomId: string,
  sectionId: string,
): Promise<number> {
  await lockBoardScope(tx, { kind: "section", dataRoomId, sectionId: null });

  const topLevel = await tx
    .select({ id: dataRoomBoardItem.id })
    .from(dataRoomBoardItem)
    .where(
      andAll(
        eq(dataRoomBoardItem.dataRoomId, dataRoomId),
        eq(dataRoomBoardItem.sectionId, sectionId),
        isNull(dataRoomBoardItem.parentItemId),
      ),
    )
    .orderBy(orderByKeyAsc());

  if (topLevel.length > 0) {
    // Include archived rows: a restored task must not collide with fresh keys.
    const [last] = await tx
      .select({ orderIndex: dataRoomBoardItem.orderIndex })
      .from(dataRoomBoardItem)
      .where(
        andAll(
          eq(dataRoomBoardItem.dataRoomId, dataRoomId),
          isNull(dataRoomBoardItem.sectionId),
          isNull(dataRoomBoardItem.parentItemId),
        ),
      )
      .orderBy(sql`${dataRoomBoardItem.orderIndex} collate "C" desc`)
      .limit(1);

    const keys = generateNKeysBetween(
      last?.orderIndex ?? null,
      null,
      topLevel.length,
    );
    const values = sql.join(
      topLevel.map(
        (row, i) => sql`(${row.id}::uuid, ${defined(keys[i])}::text)`,
      ),
      sql`, `,
    );
    await tx.execute(sql`UPDATE "dataRoomBoardItem" SET
          "orderIndex" = v."orderIndex",
          "updatedAt" = now()
        FROM (VALUES ${values}) AS v("id", "orderIndex")
        WHERE "dataRoomBoardItem"."id" = v."id"`);
  }

  const [moved] = await tx
    .select({ moved: count() })
    .from(dataRoomBoardItem)
    .where(
      andAll(
        eq(dataRoomBoardItem.dataRoomId, dataRoomId),
        eq(dataRoomBoardItem.sectionId, sectionId),
      ),
    );
  return Number(moved?.moved ?? 0);
}
