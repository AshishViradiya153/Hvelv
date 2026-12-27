import "server-only";

import { asc, desc, type SQL } from "@hvelv/db";

import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";

type OrderByExpression = Parameters<typeof asc>[0];

export function buildOrderBy(
  sort: string | undefined,
  mapping: Record<string, OrderByExpression>,
  defaultOrderBy: SQL[],
  tieBreaker: SQL,
  options?: {
    addedBy?: OrderByExpression | undefined;
  },
): SQL[] {
  const sortItems = tryParseColumnSortParam(sort);
  if (!sortItems || sortItems.length === 0) return defaultOrderBy;

  const parts: SQL[] = [];
  for (const sortItem of sortItems) {
    const col =
      sortItem.id === "addedBy"
        ? options?.addedBy
        : Object.hasOwn(mapping, sortItem.id)
          ? mapping[sortItem.id]
          : undefined;
    if (col) {
      parts.push(sortItem.desc ? desc(col) : asc(col));
    }
  }

  return parts.length > 0 ? [...parts, tieBreaker] : defaultOrderBy;
}
