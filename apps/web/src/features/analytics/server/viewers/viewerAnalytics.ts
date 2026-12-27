import "server-only";

import {
  count,
  db,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  notInArray,
  sql,
  type DbOrTx,
  type SQL,
} from "@hvelv/db";
import { View, Viewer } from "@hvelv/db/schema";
import {
  containsLikePattern,
  normalizeOptionSearch,
  OPTION_SEARCH_LIMIT,
} from "@hvelv/shared/lib/listParams";
import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import {
  ANON_VIEWER,
  ANONYMOUS_VIEWER_LABEL,
  parseViewerEmails,
  type ViewerOption,
} from "@/features/analytics/shared/viewers/viewerFilterParams.ts";
import { readVerifiedOnly } from "@/features/content";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { verifiedViewCondition } from "@/lib/db/viewScope";
import { defined } from "@/lib/defined";
import { isUuid } from "@/lib/utils/isUuid";

import { cappedViewIds, MAX_VIEW_ID_LIST } from "./viewIdLimit";

export type ViewScope = {
  documentId: string;
  /** Org binding of the underlying document; every view is constrained by it. */
  organizationId: string;
  since?: Date | undefined;
  until?: Date | undefined;
  excludeInternal?: boolean | undefined;
  verifiedOnly?: boolean | undefined;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  linkId?: string | undefined;
  /** "event" leaves period filtering to pipes; no second viewedAt window. */
  periodScopedBy?: "event" | "view" | undefined;
};

function shouldApplyViewTimeBounds(scope: {
  periodScopedBy?: "event" | "view" | undefined;
}): boolean {
  return scope.periodScopedBy !== "event";
}

function displayEmail(view: {
  viewerEmail: string | null;
  Viewer: { email: string } | null;
}): string | null {
  const email = view.viewerEmail?.trim() || view.Viewer?.email.trim();
  return email || null;
}

function filterValueForEmail(email: string | null): string {
  return email ?? ANON_VIEWER;
}

function viewsWhere(scope: ViewScope, t: typeof View): SQL {
  const conds: SQL[] = [
    eq(t.documentId, scope.documentId),
    eq(t.organizationId, scope.organizationId),
    eq(t.isArchived, false),
  ];

  if (scope.dataroomId) {
    conds.push(eq(t.dataRoomId, scope.dataroomId));
  }
  if (scope.groupId) {
    conds.push(eq(t.groupId, scope.groupId));
  }
  if (scope.linkId) {
    conds.push(eq(t.linkId, scope.linkId));
  }

  if (scope.excludeInternal) {
    conds.push(
      orAll(
        isNull(t.viewerId),
        exists(
          db
            .select({ one: sql`1` })
            .from(Viewer)
            .where(
              andAll(eq(Viewer.id, t.viewerId), eq(Viewer.isInternal, false)),
            ),
        ),
      ),
    );
  }

  if (shouldApplyViewTimeBounds(scope)) {
    const periodEnd = scope.until ?? new Date();
    if (scope.since) {
      conds.push(gte(t.viewedAt, scope.since));
      conds.push(lt(t.viewedAt, periodEnd));
    } else {
      conds.push(lt(t.viewedAt, periodEnd));
    }
  } else {
    // Event-scoped: pipes filter events by period, but listing every
    // all-time view id defeats the 50k cap. Events never precede view
    // creation, so a 7d-padded viewedAt prefilter is sound and bounded.
    if (scope.until) {
      conds.push(lt(t.viewedAt, scope.until));
    }
    if (scope.since) {
      conds.push(
        gte(
          t.viewedAt,
          new Date(scope.since.getTime() - 7 * 24 * 60 * 60 * 1000),
        ),
      );
    }
  }

  if (scope.verifiedOnly) {
    conds.push(verifiedViewCondition(t));
  }

  return andAll(...conds);
}

function emailsWhere(viewerEmails: string[], t: typeof View): SQL | null {
  if (viewerEmails.length === 0) return null;

  const includeAnonymous = viewerEmails.includes(ANON_VIEWER);
  const selectedEmails = viewerEmails.filter((email) => email !== ANON_VIEWER);

  const orClauses: SQL[] = [];

  if (selectedEmails.length > 0) {
    orClauses.push(
      inArray(t.viewerEmail, selectedEmails),
      exists(
        db
          .select({ one: sql`1` })
          .from(Viewer)
          .where(
            andAll(
              eq(Viewer.id, t.viewerId),
              inArray(Viewer.email, selectedEmails),
            ),
          ),
      ),
    );
  }

  if (includeAnonymous) {
    orClauses.push(
      andAll(
        orAll(isNull(t.viewerEmail), eq(t.viewerEmail, "")),
        orAll(
          isNull(t.viewerId),
          exists(
            db
              .select({ one: sql`1` })
              .from(Viewer)
              .where(andAll(eq(Viewer.id, t.viewerId), eq(Viewer.email, ""))),
          ),
        ),
      ),
    );
  }

  if (orClauses.length === 0) return null;

  return orAll(...orClauses);
}

function mergeViewerOption(
  counts: Map<string, { label: string; visitCount: number }>,
  email: string | null,
  addCount: number,
) {
  const value = filterValueForEmail(email);
  const label = email ?? ANONYMOUS_VIEWER_LABEL;
  const existing = counts.get(value);
  if (existing) {
    existing.visitCount += addCount;
  } else {
    counts.set(value, { label, visitCount: addCount });
  }
}

export type ViewerOptionOptions = {
  search?: string | undefined;
  /** Filter values that must survive the search cap (the current selection). */
  includeValues?: string[] | undefined;
};

/** Best matching picker labels plus `includeValues`, so a selected filter never disappears. */
export async function listViewerOptions(
  client: DbOrTx,
  scope: ViewScope,
  options: ViewerOptionOptions = {},
): Promise<ViewerOption[]> {
  const where = viewsWhere(scope, View);
  const search = normalizeOptionSearch(options.search);
  const searchPattern = containsLikePattern(search);
  const includeValues = new Set(options.includeValues ?? []);
  const includeEmails = [...includeValues].filter(
    (value) => value !== ANON_VIEWER,
  );
  const includeAnonymous = includeValues.has(ANON_VIEWER);
  const hasIncludeEmails = includeEmails.length > 0;

  const emailBase = andAll(
    where,
    isNotNull(View.viewerEmail),
    ne(View.viewerEmail, ""),
  );
  const viewerBase = andAll(
    where,
    orAll(isNull(View.viewerEmail), eq(View.viewerEmail, "")),
    isNotNull(View.viewerId),
  );

  // Matches exclude pinned emails so a value's count is never added twice.
  const matchEmail: SQL[] = [];
  if (searchPattern) matchEmail.push(ilike(View.viewerEmail, searchPattern));
  if (hasIncludeEmails) {
    matchEmail.push(notInArray(View.viewerEmail, includeEmails));
  }

  const matchViewer: SQL[] = [];
  if (searchPattern) matchViewer.push(ilike(Viewer.email, searchPattern));
  if (hasIncludeEmails) {
    matchViewer.push(notInArray(Viewer.email, includeEmails));
  }

  const includeEmailWhere = hasIncludeEmails
    ? andAll(emailBase, inArray(View.viewerEmail, includeEmails))
    : null;
  const includeViewerWhere = hasIncludeEmails
    ? andAll(viewerBase, inArray(Viewer.email, includeEmails))
    : null;

  const anonymousWhere = andAll(
    where,
    orAll(isNull(View.viewerEmail), eq(View.viewerEmail, "")),
    orAll(
      isNull(View.viewerId),
      exists(
        db
          .select({ one: sql`1` })
          .from(Viewer)
          .where(andAll(eq(Viewer.id, View.viewerId), eq(Viewer.email, ""))),
      ),
    ),
  );

  const anonymousWanted =
    includeAnonymous ||
    !search ||
    ANONYMOUS_VIEWER_LABEL.toLowerCase().includes(search.toLowerCase());

  const [matchEmails, matchViewers, pinnedEmails, pinnedViewers, anonymous] =
    await Promise.all([
      client
        .select({ email: View.viewerEmail, visitCount: count() })
        .from(View)
        .where(andAll(emailBase, ...matchEmail))
        .groupBy(View.viewerEmail)
        .orderBy(sql`lower(${View.viewerEmail})`)
        .limit(OPTION_SEARCH_LIMIT),
      client
        .select({ email: Viewer.email, visitCount: count() })
        .from(View)
        .innerJoin(Viewer, eq(Viewer.id, View.viewerId))
        .where(andAll(viewerBase, ...matchViewer))
        .groupBy(Viewer.email)
        .orderBy(sql`lower(${Viewer.email})`)
        .limit(OPTION_SEARCH_LIMIT),
      includeEmailWhere
        ? client
            .select({ email: View.viewerEmail, visitCount: count() })
            .from(View)
            .where(includeEmailWhere)
            .groupBy(View.viewerEmail)
        : Promise.resolve([]),
      includeViewerWhere
        ? client
            .select({ email: Viewer.email, visitCount: count() })
            .from(View)
            .innerJoin(Viewer, eq(Viewer.id, View.viewerId))
            .where(includeViewerWhere)
            .groupBy(Viewer.email)
        : Promise.resolve([]),
      anonymousWanted
        ? client.$count(View, anonymousWhere)
        : Promise.resolve(0),
    ]);

  const matches = new Map<string, { label: string; visitCount: number }>();
  for (const row of [...matchEmails, ...matchViewers]) {
    const email = row.email?.trim() ?? null;
    if (!email) continue;
    mergeViewerOption(matches, email, Number(row.visitCount));
  }

  const counts = new Map<string, { label: string; visitCount: number }>();
  const bestMatches = [...matches.entries()]
    .toSorted(([, a], [, b]) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
    )
    .slice(0, OPTION_SEARCH_LIMIT);
  for (const [value, option] of bestMatches) counts.set(value, option);

  // Pinned selections and the anonymous bucket are never cut by the cap.
  for (const row of [...pinnedEmails, ...pinnedViewers]) {
    const email = row.email?.trim() ?? null;
    if (!email) continue;
    mergeViewerOption(counts, email, Number(row.visitCount));
  }
  if (anonymous > 0) {
    mergeViewerOption(counts, null, anonymous);
  }

  return Array.from(counts.entries())
    .map(([value, { label, visitCount }]) => ({
      value,
      label,
      visitCount,
    }))
    .toSorted((a, b) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
    );
}

export async function viewIdsByEmails(
  client: DbOrTx,
  scope: ViewScope & { viewerEmails: string[] },
): Promise<string[]> {
  const { viewerEmails, ...viewScope } = scope;

  if (viewerEmails.length === 0) return [];
  const emailFilter = (t: typeof View): SQL =>
    defined(emailsWhere(viewerEmails, t));

  const includeAnonymous = viewerEmails.includes(ANON_VIEWER);

  if (!includeAnonymous) {
    const views = await client.query.View.findMany({
      columns: { id: true },
      where: {
        RAW: (t) => andAll(viewsWhere(viewScope, t), emailFilter(t)),
      },
      limit: MAX_VIEW_ID_LIST + 1,
    });
    return cappedViewIds(
      views.map((view) => view.id),
      "viewer filter",
    );
  }

  const selected = new Set(viewerEmails);
  const views = await client.query.View.findMany({
    columns: { id: true, viewerEmail: true },
    where: {
      RAW: (t) => andAll(viewsWhere(viewScope, t), emailFilter(t)),
    },
    with: {
      Viewer: {
        columns: { email: true },
      },
    },
    limit: MAX_VIEW_ID_LIST + 1,
  });

  const viewIds: string[] = [];
  for (const view of views) {
    if (selected.has(filterValueForEmail(displayEmail(view)))) {
      viewIds.push(view.id);
    }
  }
  return cappedViewIds(viewIds, "viewer filter");
}

export async function listViewIds(
  client: DbOrTx,
  scope: ViewScope,
): Promise<string[]> {
  const views = await client.query.View.findMany({
    columns: { id: true },
    where: { RAW: (t) => viewsWhere(scope, t) },
    limit: MAX_VIEW_ID_LIST + 1,
  });
  return cappedViewIds(
    views.map((view) => view.id),
    "analytics scope",
  );
}

/** Matches nothing but was scoped; unlike "not scoped", it must not fall back to the caller's scope. */
export function isEmptyScope(viewIds: string[] | undefined): boolean {
  return viewIds !== undefined && viewIds.length === 0;
}

/** `undefined` = unscoped, `[]` = scoped with no matches; keep a list to avoid join/re-split allocation. */
export async function resolveViewIdsParam(
  client: DbOrTx,
  params: ViewScope & {
    searchParams: URLSearchParams;
  },
): Promise<string[] | undefined> {
  const { searchParams, ...scope } = params;
  const verifiedOnly = readVerifiedOnly(
    searchParams,
    QUERY_KEYS.documentAnalytics.verifiedOnly,
  );
  const dataroomId =
    scope.dataroomId ?? safeTrimOrUndefined(searchParams.get("dataroomId"));
  const groupId =
    scope.groupId ?? safeTrimOrUndefined(searchParams.get("groupId"));
  const linkId =
    scope.linkId ?? safeTrimOrUndefined(searchParams.get("linkId"));
  const viewScope: ViewScope = {
    ...scope,
    verifiedOnly,
    ...(dataroomId ? { dataroomId } : {}),
    ...(groupId ? { groupId } : {}),
    ...(linkId ? { linkId } : {}),
  };

  if (searchParams.has("viewIds")) {
    // Cap, then re-scope server-side: ids from another doc/org are dropped,
    // and huge docs never hit the id ceiling.
    const requested = cappedViewIds(
      (searchParams.get("viewIds") ?? "")
        .split(",")
        .map((id) => id.trim())
        .filter(isUuid),
      "view filter",
    );
    if (requested.length === 0) return [];
    const scopedRows = await client.query.View.findMany({
      columns: { id: true },
      where: {
        RAW: (t) => andAll(viewsWhere(viewScope, t), inArray(t.id, requested)),
      },
      limit: requested.length,
    });
    return scopedRows.map((row) => row.id);
  }

  const viewerEmails = parseViewerEmails(searchParams);
  if (viewerEmails !== undefined) {
    return viewIdsByEmails(client, {
      ...viewScope,
      viewerEmails,
    });
  }

  if (verifiedOnly || dataroomId || groupId || linkId) {
    return listViewIds(client, viewScope);
  }

  return undefined;
}
