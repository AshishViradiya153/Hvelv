import "server-only";

import { sql, type DbOrTx } from "@hvelv/db";

/** Transaction-scoped advisory lock; released on commit or rollback. */
export async function advisoryXactLock(tx: DbOrTx, key: string): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`,
  );
}

/** Lock many keys in ONE round trip. Keys MUST arrive pre-sorted: array
 * order is the lock acquisition order (deadlock freedom). */
export async function advisoryXactLockMany(
  tx: DbOrTx,
  keys: readonly string[],
): Promise<void> {
  if (keys.length === 0) return;
  const values = sql.join(
    keys.map((k) => sql`${k}`),
    sql`, `,
  );
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(k, 0)) FROM unnest(ARRAY[${values}]::text[]) WITH ORDINALITY AS u(k, ord) ORDER BY ord`,
  );
}
