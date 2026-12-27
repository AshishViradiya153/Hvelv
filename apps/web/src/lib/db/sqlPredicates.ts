import "server-only";

import { and, or, type SQL } from "@hvelv/db";

/** Empty predicates would mean no filter (a cross-tenant leak), so the non-empty case is enforced here. */
export function andAll(...conds: SQL[]): SQL {
  const clause = and(...conds);
  if (!clause) {
    throw new Error("andAll() requires at least one condition");
  }
  return clause;
}

/** Guaranteed non-empty alternation (e.g. a fixed set of node types). */
export function orAll(...conds: SQL[]): SQL {
  const clause = or(...conds);
  if (!clause) {
    throw new Error("orAll() requires at least one condition");
  }
  return clause;
}
