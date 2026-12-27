import "server-only";

import {
  and,
  db,
  eq,
  exists,
  ilike,
  isNotNull,
  sql,
  type SQL,
} from "@hvelv/db";
import { View, Viewer } from "@hvelv/db/schema";
import { escapeLikePattern } from "@hvelv/shared/lib/listParams";

import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { agreementAcceptedCond } from "@/lib/db/viewAgreementAcceptance";
import { verifiedViewCondition } from "@/lib/db/viewScope";

function appendVerifiedWhere(
  conds: SQL[],
  verifiedOnly: boolean | undefined,
): void {
  if (verifiedOnly) {
    conds.push(verifiedViewCondition(View));
  }
}

function appendViewerSearchWhere(conds: SQL[], viewer?: string): void {
  const term = viewer?.trim();
  if (!term) return;

  // A complete email is an identity, not a search term: match it exactly so a
  // contact drill-down cannot pull in a viewer whose email merely contains it.
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(term)) {
    const exact = escapeLikePattern(term);
    conds.push(
      orAll(
        ilike(View.viewerEmail, exact),
        exists(
          db
            .select({ one: sql`1` })
            .from(Viewer)
            .where(
              and(eq(Viewer.id, View.viewerId), ilike(Viewer.email, exact)),
            ),
        ),
      ),
    );
    return;
  }

  const pattern = `%${escapeLikePattern(term)}%`;
  conds.push(
    orAll(
      ilike(View.viewerName, pattern),
      ilike(View.viewerEmail, pattern),
      exists(
        db
          .select({ one: sql`1` })
          .from(Viewer)
          .where(
            and(eq(Viewer.id, View.viewerId), ilike(Viewer.email, pattern)),
          ),
      ),
    ),
  );
}

function appendDownloadedWhere(conds: SQL[], downloadedOnly?: boolean): void {
  if (downloadedOnly) {
    conds.push(isNotNull(View.downloadedAt));
  }
}

function appendAgreementWhere(conds: SQL[], agreementOnly?: boolean): void {
  if (agreementOnly) {
    conds.push(agreementAcceptedCond(View));
  }
}

function appendInternalWhere(conds: SQL[], internalOnly?: boolean): void {
  if (internalOnly) {
    conds.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(Viewer)
          .where(
            and(eq(Viewer.id, View.viewerId), eq(Viewer.isInternal, true)),
          ),
      ),
    );
  }
}

function appendVisitFilters(
  conds: SQL[],
  options?: {
    viewer?: string | undefined;
    verifiedOnly?: boolean | undefined;
    downloadedOnly?: boolean | undefined;
    agreementOnly?: boolean | undefined;
    internalOnly?: boolean | undefined;
  },
): void {
  appendViewerSearchWhere(conds, options?.viewer);
  appendVerifiedWhere(conds, options?.verifiedOnly);
  appendDownloadedWhere(conds, options?.downloadedOnly);
  appendAgreementWhere(conds, options?.agreementOnly);
  appendInternalWhere(conds, options?.internalOnly);
}

export function withVisitFilters(
  baseConds: SQL[],
  options?: {
    viewer?: string | undefined;
    verifiedOnly?: boolean | undefined;
    downloadedOnly?: boolean | undefined;
    agreementOnly?: boolean | undefined;
    internalOnly?: boolean | undefined;
  },
): SQL {
  const conds = [...baseConds];
  appendVisitFilters(conds, options);
  return andAll(...conds);
}
