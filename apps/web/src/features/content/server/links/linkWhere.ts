import "server-only";

import { eq, gte, isNull, type SQL } from "@hvelv/db";
import { Link } from "@hvelv/db/schema";

import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";

export function appendAndClause(conds: SQL[], clause: SQL): void {
  conds.push(clause);
}
export function appendOrClause(conds: SQL[], conditions: SQL[]): void {
  if (conditions.length === 0) return;
  if (conditions.length === 1) {
    appendAndClause(conds, defined(conditions[0]));
    return;
  }
  appendAndClause(conds, orAll(...conditions));
}
type LinkTable = typeof Link;
export function manageableDataroomWhere(
  t: LinkTable,
  now: Date = new Date(),
): SQL {
  return andAll(
    eq(t.isArchived, false),
    eq(t.isActive, true),
    orAll(isNull(t.expiresAt), gte(t.expiresAt, now)),
  );
}
