import "server-only";

import { sql, type SQL, type SQLWrapper } from "@hvelv/db";
import { parseAccessInput } from "@hvelv/shared/lib/accessList";
import { extractEmailDomain } from "@hvelv/shared/lib/domain";
import { escapeLikePattern } from "@hvelv/shared/lib/escapeLike";

function parseAccessListFilterTerms(query: string): string[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const { valid } = parseAccessInput(trimmed);
  if (valid.length > 0) {
    return valid;
  }

  return trimmed
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0);
}

function normalizeDomainToken(value: string): string | null {
  const lower = value.trim().toLowerCase();
  if (!lower) return null;
  if (lower.startsWith("@")) return lower;
  if (!lower.includes("@")) return `@${lower}`;
  return extractEmailDomain(lower);
}

/** A `text[]` entry contains a term or shares its `@domain`, in SQL. */
function listMatchesTerms(list: SQLWrapper, terms: string[]): SQL {
  const entry = sql`lower(btrim(e))`;
  // Mirrors extractEmailDomain / normalizeDomainToken: "@x" stays, "x" is a
  // bare domain, "a@x" yields its last "@x".
  const entryDomain = sql`(case
    when ${entry} like '@%' then ${entry}
    when strpos(${entry}, '@') = 0 then '@' || ${entry}
    else nullif('@' || reverse(split_part(reverse(${entry}), '@', 1)), '@')
  end)`;
  const matches = terms.map((raw) => {
    const term = raw.trim().toLowerCase();
    const contains = sql`${entry} like ${`%${escapeLikePattern(term)}%`} escape '\\'`;
    const domain = normalizeDomainToken(term);
    return domain ? sql`(${contains} or ${entryDomain} = ${domain})` : contains;
  });
  const anyTerm = matches.length > 0 ? sql.join(matches, sql` or `) : sql`true`;
  return sql`exists (select 1 from unnest(${list}) as e where ${entry} <> '' and (${anyTerm}))`;
}

export function linkAccessListFiltersActive(queries: {
  allowListQuery?: string | undefined;
  blockListQuery?: string | undefined;
}): boolean {
  return Boolean(
    queries.allowListQuery?.trim() || queries.blockListQuery?.trim(),
  );
}

/** Allow-/block-list search as SQL predicates; empty when neither is set. */
export function linkAccessListWhere(
  columns: { allowList: SQLWrapper; denyList: SQLWrapper },
  queries: {
    allowListQuery?: string | undefined;
    blockListQuery?: string | undefined;
  },
): SQL[] {
  const conditions: SQL[] = [];
  const allow = queries.allowListQuery?.trim();
  if (allow) {
    conditions.push(
      listMatchesTerms(columns.allowList, parseAccessListFilterTerms(allow)),
    );
  }
  const block = queries.blockListQuery?.trim();
  if (block) {
    conditions.push(
      listMatchesTerms(columns.denyList, parseAccessListFilterTerms(block)),
    );
  }
  return conditions;
}
