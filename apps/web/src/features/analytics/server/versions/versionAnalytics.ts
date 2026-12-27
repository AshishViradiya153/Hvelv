import "server-only";

import { eq, exists, gte, isNull, lt, sql, type DB } from "@hvelv/db";
import { Viewer } from "@hvelv/db/schema";

import { andAll, orAll } from "@/lib/db/sqlPredicates";

import { cappedViewIds, MAX_VIEW_ID_LIST } from "../viewers/viewIdLimit";

export interface ExternalViewIdsInput {
  documentId: string;
  /** Org binding of the underlying document; every view is constrained by it. */
  organizationId: string;
  since?: Date | undefined;
  until?: Date | undefined;
  excludeDownloadOnly?: boolean | undefined;
  /** See `ViewScope.periodScopedBy`: "event" leaves period filtering to pipes. */
  periodScopedBy?: "event" | "view" | undefined;
}

export async function listExternalViewIds(
  dbClient: DB,
  params: ExternalViewIdsInput,
): Promise<string[]> {
  const {
    documentId,
    organizationId,
    since,
    until,
    excludeDownloadOnly = false,
    periodScopedBy = "view",
  } = params;
  const periodEnd = until ?? new Date();

  const views = await dbClient.query.View.findMany({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.documentId, documentId),
          eq(t.organizationId, organizationId),
          eq(t.isArchived, false),
          ...(excludeDownloadOnly ? [eq(t.isDownloadOnly, false)] : []),
          ...(periodScopedBy === "event"
            ? []
            : since
              ? [gte(t.viewedAt, since), lt(t.viewedAt, periodEnd)]
              : [lt(t.viewedAt, periodEnd)]),
          orAll(
            isNull(t.viewerId),
            exists(
              dbClient
                .select({ one: sql`1` })
                .from(Viewer)
                .where(
                  andAll(
                    eq(Viewer.id, t.viewerId),
                    eq(Viewer.isInternal, false),
                  ),
                ),
            ),
          ),
        ),
    },
    // The ceiling is enforced on the read, not after it: an unbounded list
    // would be in memory before anything could object.
    limit: MAX_VIEW_ID_LIST + 1,
  });

  // The same ceiling and failure as every other view-id list.
  return cappedViewIds(
    views.map((v) => v.id),
    "analytics scope",
  );
}
