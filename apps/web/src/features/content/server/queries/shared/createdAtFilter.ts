import "server-only";

import { gte, lt, type SQL, type SQLWrapper } from "@hvelv/db";
import { Link } from "@hvelv/db/schema";

import type { CreatedAtFilterOptions } from "@/features/content/shared/tables/params/tableParams.ts";

export type { CreatedAtFilterOptions } from "@/features/content/shared/tables/params/tableParams.ts";

/** True when a createdAt range is present (widens root scope like name/tags). */
export function hasCreatedAtFilter(
  bounds?: CreatedAtFilterOptions | null,
): boolean {
  return Boolean(bounds?.createdFrom || bounds?.createdToExclusive);
}

export function appendCreatedAtSql(
  conds: SQL[],
  column: SQLWrapper,
  bounds?: CreatedAtFilterOptions,
): void {
  if (bounds?.createdFrom) {
    conds.push(gte(column, bounds.createdFrom));
  }
  if (bounds?.createdToExclusive) {
    conds.push(lt(column, bounds.createdToExclusive));
  }
}

export function applyLinkExpiresAt(
  conds: SQL[],
  bounds?: CreatedAtFilterOptions,
): void {
  appendCreatedAtSql(conds, Link.expiresAt, bounds);
}

export function applyLinkCreatedAt(
  conds: SQL[],
  bounds?: CreatedAtFilterOptions,
): void {
  appendCreatedAtSql(conds, Link.createdAt, bounds);
}
