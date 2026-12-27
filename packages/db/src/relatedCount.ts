import {
  getColumnTable,
  getTableName,
  sql,
  type AnyColumn,
  type SQL,
  type SQLWrapper,
  type Table,
} from "drizzle-orm";

/** COUNT(*) subquery, for use in RQBv2 `extras`. */
export function relatedCount(table: Table, where: SQLWrapper) {
  return sql<number>`(select count(*)::int from ${sql.identifier(getTableName(table))} where ${where})`;
}

/** Qualified `"Table"."col"` for `relatedCount` predicates. */
export function fk(column: AnyColumn): SQL {
  // drizzle-rc types widen getTableName's result to `any` for AnyColumn;
  // pin it to string at this single interop point.
  const tableName = getTableName(getColumnTable(column)) as string;
  return sql`${sql.identifier(tableName)}.${sql.identifier(column.name)}`;
}
