import "server-only";

import { eq, isNotNull, isNull, ne, type SQL } from "@hvelv/db";
import { Link } from "@hvelv/db/schema";

import { appendAndClause } from "@/features/content/server/links/linkWhere";
import type { LinkAdvancedFilters } from "@/lib/constants/linkFilters";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

function applyHasNoneFilter(
  conds: SQL[],
  values: Array<"has" | "none"> | undefined,
  hasCondition: SQL,
  noneCondition: SQL,
): void {
  if (!values?.length) return;

  const has = values.includes("has");
  const none = values.includes("none");
  if (has && none) return;

  if (has) {
    appendAndClause(conds, hasCondition);
    return;
  }

  if (none) {
    appendAndClause(conds, noneCondition);
  }
}

function applyOnOffFilter(
  conds: SQL[],
  values: Array<"on" | "off"> | undefined,
  column:
    | typeof Link.emailProtected
    | typeof Link.emailAuthenticated
    | typeof Link.enableAgreement
    | typeof Link.enableWatermark
    | typeof Link.enableScreenshotProtection,
): void {
  if (!values?.length) return;

  const on = values.includes("on");
  const off = values.includes("off");
  if (on && off) return;

  if (on) {
    appendAndClause(conds, eq(column, true));
    return;
  }

  appendAndClause(conds, orAll(eq(column, false), isNull(column)));
}

export function applyLinkAdvancedFilters(
  conds: SQL[],
  filters: LinkAdvancedFilters | undefined,
): void {
  if (!filters) return;

  applyHasNoneFilter(
    conds,
    filters.password,
    andAll(isNotNull(Link.password), ne(Link.password, "")),
    orAll(isNull(Link.password), eq(Link.password, "")),
  );

  applyOnOffFilter(conds, filters.emailRequired, Link.emailProtected);
  applyOnOffFilter(conds, filters.emailAuthenticated, Link.emailAuthenticated);
  applyOnOffFilter(conds, filters.agreement, Link.enableAgreement);
  applyOnOffFilter(conds, filters.watermark, Link.enableWatermark);
  applyOnOffFilter(conds, filters.screenshot, Link.enableScreenshotProtection);
}
