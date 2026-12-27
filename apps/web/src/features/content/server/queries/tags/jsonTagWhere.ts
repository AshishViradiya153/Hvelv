import { defined } from "@/lib/defined";

import "server-only";

import { sql, type SQL, type SQLWrapper } from "@hvelv/db";

/** Any-of tag predicate: `@>` for one id, `?|` for many - both index-friendly.
 *  Returns null when no ids are given. */
export function jsonTagAnyOfSql(
  tagsColumn: SQLWrapper,
  tagIds?: readonly string[] | null,
): SQL | null {
  const ids = (tagIds ?? []).flatMap((id) => {
    const trimmed = id.trim();
    return trimmed ? [trimmed] : [];
  });
  if (ids.length === 0) return null;
  if (ids.length === 1) {
    return sql`${tagsColumn} @> ${JSON.stringify([defined(ids[0])])}::jsonb`;
  }
  return sql`${tagsColumn} ?| ARRAY[${sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )}]::text[]`;
}
export function appendJsonTagAnyOfSql(
  conds: SQL[],
  tagsColumn: SQLWrapper,
  tagIds?: readonly string[] | null,
): void {
  const expr = jsonTagAnyOfSql(tagsColumn, tagIds);
  if (expr) conds.push(expr);
}
