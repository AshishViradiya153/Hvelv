import "server-only";

import { sql, type SQL } from "@hvelv/db";

/** Bind a text list as parameters; an empty list would render invalid `IN ()`. */
export function sqlTextList(ids: readonly string[]): SQL {
  if (ids.length === 0) {
    throw new Error("sqlTextList() requires at least one value");
  }
  return sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
}
