import "server-only";

import { sql, type DbOrTx } from "@hvelv/db";

import { pgDriverMeta } from "@/lib/db/pgDriverError";
import { collisionName } from "@/lib/utils/collisionName";

const NAME_CONSTRAINTS = new Set([
  "node_room_name_key",
  "node_lib_name_key",
  "node_personal_name_key",
]);

function isNameKeyCollision(error: unknown): boolean {
  const { code, constraint } = pgDriverMeta(error);
  return (
    code === "23505" &&
    constraint !== undefined &&
    NAME_CONSTRAINTS.has(constraint)
  );
}

export async function withNameCollisionRetry<T>(params: {
  tx: DbOrTx;
  savepoint: string;
  desired: string;
  attempts?: number;
  run: (name: string) => Promise<T>;
}): Promise<T> {
  const { tx, savepoint, desired, run } = params;
  const attempts = params.attempts ?? 4;
  const marker = sql.identifier(savepoint);
  let name = desired;

  for (let attempt = 0; ; attempt++) {
    await tx.execute(sql`SAVEPOINT ${marker}`);
    try {
      const result = await run(name);
      await tx.execute(sql`RELEASE SAVEPOINT ${marker}`);
      return result;
    } catch (error) {
      await tx.execute(sql`ROLLBACK TO SAVEPOINT ${marker}`);
      await tx.execute(sql`RELEASE SAVEPOINT ${marker}`);
      if (!isNameKeyCollision(error) || attempt + 1 >= attempts) throw error;
      name = collisionName(desired);
    }
  }
}
