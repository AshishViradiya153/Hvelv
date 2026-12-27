import { and, or, sql, type AnyColumn, type SQL } from "@hvelv/db";

/** Keyset cursor predicate for (time, id) sweeps: rows strictly after the
 * cursor. `timeColumn` may be a SQL expression (e.g. a coalesced expiry). */
export function keysetCursorCondition(
  timeColumn: AnyColumn | SQL,
  idColumn: AnyColumn,
  cursor: { at: Date; id: string } | null,
): SQL | undefined {
  if (!cursor) return undefined;
  return or(
    sql`${timeColumn} > ${cursor.at}`,
    and(sql`${timeColumn} = ${cursor.at}`, sql`${idColumn} > ${cursor.id}`),
  );
}

/** Budgeted keyset sweep: fetch page, handle, advance on the last row.
 * `maxBatches` bounds one sweep so a backlogged pass cannot drain the shared
 * run budget and starve the sweeps after it. */
export async function sweepKeyset<
  Row extends { id: string; at: Date | null },
>(args: {
  batchSize: number;
  withinBudget: () => boolean;
  maxBatches?: number | undefined;
  fetchBatch: (cursor: { at: Date; id: string } | null) => Promise<Row[]>;
  handle: (batch: Row[]) => Promise<number>;
}): Promise<number> {
  let total = 0;
  let batches = 0;
  let cursor: { at: Date; id: string } | null = null;
  for (;;) {
    if (args.maxBatches !== undefined && batches >= args.maxBatches) break;
    if (!args.withinBudget()) break;
    const batch = await args.fetchBatch(cursor);
    if (batch.length === 0) break;
    batches += 1;
    total += await args.handle(batch);
    const last = batch.at(-1);
    if (!last?.at) break;
    cursor = { at: last.at, id: last.id };
    if (batch.length < args.batchSize) break;
  }
  return total;
}

/** Batched select-ids → delete-by-ids purge loop shared by retention
 * sweeps. Breaks on a short delete as well as a short select: re-selecting
 * the same survivors would spin until the budget dies. */
export async function purgeInBatches(args: {
  batchSize: number;
  withinBudget: () => boolean;
  selectIds: () => Promise<string[]>;
  deleteIds: (ids: string[]) => Promise<number>;
}): Promise<number> {
  let total = 0;
  for (;;) {
    if (!args.withinBudget()) break;
    const ids = await args.selectIds();
    if (ids.length === 0) break;
    const deleted = await args.deleteIds(ids);
    total += deleted;
    if (deleted < args.batchSize) break;
  }
  return total;
}
