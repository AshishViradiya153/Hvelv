"use client";

import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useQueryState } from "nuqs";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { MostVisited } from "@/features/analytics/server/queries/visits/docs/mostVisited";
import type {
  RecentVisits,
  ViewerFilterOptions,
} from "@/features/analytics/server/queries/visits/visitors/recentVisits";
import { ANALYTICS_MAX_PER_PAGE } from "@/features/analytics/shared/dataroom/params/limits.ts";
import {
  ANALYTICS_DEFAULT_PER_PAGE,
  clampPerPage,
  MOST_VISITED_PAGE_KEY,
  MOST_VISITED_PER_PAGE_KEY,
  MOST_VISITED_SORT_KEY,
  RECENT_VISITS_CURSOR_KEY,
  RECENT_VISITS_PAGE_KEY,
  RECENT_VISITS_PER_PAGE_KEY,
  RECENT_VISITS_SORT_KEY,
  RECENT_VISITS_VERIFIED_KEY,
  VISITED_NAME_KEY,
  type MostVisitedSortId,
  type RecentVisitsSortId,
} from "@/features/analytics/shared/dataroom/reads/analytics.ts";
import {
  apiPageSchema,
  pageCountFor,
} from "@/features/analytics/shared/dataroom/reads/apiPage.ts";
import { buildAnalyticsParams } from "@/features/analytics/shared/viewers/queryParams.ts";
import {
  useInvalidCursorRecovery,
  useResetPageBeyondCount,
  useResetPageOnFilter,
  useServedPage,
  useTableCursor,
  VERIFIED_VALUE,
  verifiedParamParser,
} from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  useTableMultiFilter,
  useTablePageState,
  useTablePerPageState,
  useTableSortState,
  useTableTextFilterState,
} from "@/hooks/query/useTableUrlState";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, useOptionSearch } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";
import { getApiRoomAnalyticsUrl } from "@/lib/utils/routes/apiRoutes";

export const visitUploadSchema = z.object({
  documentId: z.string(),
  name: z.string(),
  folderCrumbs: z.array(z.object({ id: z.string(), name: z.string() })),
  dataRoomId: z.string().nullable(),
  type: z.string().nullable(),
  contentType: z.string().nullable(),
  uploadedAt: z.coerce.date(),
  uploadedByEmail: z.string().nullable(),
});

const recentVisitsSchema = z.object({
  visits: z.array(
    z.object({
      viewId: z.string(),
      viewerId: z.string().nullable(),
      viewerName: z.string().nullable(),
      viewerEmail: z.string().nullable(),
      linkId: z.string().nullable(),
      isEmailVerified: z.boolean(),
      isInternal: z.boolean(),
      isAgreementAccepted: z.boolean(),
      documentsVisited: z.number(),
      documentIds: z.array(z.string()),
      downloads: z.number(),
      uploadCount: z.number(),
      uploads: z.array(visitUploadSchema),
      firstVisited: z.coerce.date(),
      lastVisited: z.coerce.date(),
    }),
  ),
  asOf: z.string(),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
  totalDownloads: z.number(),
  totalUploads: z.number(),
  uniqueViewers: z.number(),
  totalDocumentsVisited: z.number(),
  nextCursor: z.string().optional(),
});

const recentVisitsResponseSchema = z
  .object({ data: recentVisitsSchema })
  .transform((v) => v.data);

const mostVisitedApiDocumentSchema = z.object({
  documentId: z.string(),
  documentName: z.string(),
  documentType: z.string().nullable(),
  documentContentType: z.string().nullable(),
  views: z.number(),
  visitors: z.number(),
  downloads: z.number(),
  timeSpentTotal: z.number(),
  timeSpentAverage: z.number(),
  lastViewed: z.string().nullable(),
});

const mostVisitedPageSchema = apiPageSchema(
  mostVisitedApiDocumentSchema,
).extend({
  totals: z.object({
    uniqueVisitors: z.number(),
    views: z.number(),
    downloads: z.number(),
    timeSpentSeconds: z.number(),
  }),
});

/** The v1 page in seconds → the dashboard's rows in milliseconds. */
function toMostVisited(
  page: z.infer<typeof mostVisitedPageSchema>,
  perPage: number,
): MostVisited {
  const total = page.totalCount ?? page.data.length;
  return {
    documents: page.data.map((doc) => ({
      documentId: doc.documentId,
      documentName: doc.documentName,
      documentType: doc.documentType,
      documentContentType: doc.documentContentType,
      views: doc.views,
      visitors: doc.visitors,
      downloads: doc.downloads,
      timeSpentTotalMs: Math.round(doc.timeSpentTotal * 1000),
      timeSpentAverageMs: Math.round(doc.timeSpentAverage * 1000),
      lastViewed: doc.lastViewed ? new Date(doc.lastViewed) : null,
    })),
    total,
    pageCount: pageCountFor(total, perPage),
    totalUniqueVisitors: page.totals.uniqueVisitors,
    totalViews: page.totals.views,
    totalDownloads: page.totals.downloads,
    totalTimeSpentSeconds: page.totals.timeSpentSeconds,
  };
}

const viewerFilterOptionsSchema = z.object({
  options: z.array(z.object({ value: z.string(), label: z.string() })),
});

const viewerFilterOptionsResponseSchema = z
  .object({ data: viewerFilterOptionsSchema })
  .transform((v) => v.data);

const EMPTY_FILTER_OPTIONS: ViewerFilterOptions["options"] = [];
const EMPTY_RECENT_VISITS: RecentVisits["visits"] = [];
const EMPTY_MOST_VISITED: MostVisited["documents"] = [];

type RecentVisitsQueryKeys = {
  page: string;
  perPage: string;
  sort: string;
  verified: string;
  viewer: string;
  cursor: string;
};

type AnalyticsScope = OrgScope & {
  dataroomId: string;
  groupId?: string | undefined;
  linkId?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  enabled?: boolean | undefined;
  refreshInterval?: number | undefined;
  liveUpdates?: boolean | undefined;
};

type RecentVisitsScope = AnalyticsScope & {
  queryKeys?: RecentVisitsQueryKeys | undefined;
};

function useAnalyticsScopeKey(scope: AnalyticsScope) {
  return useMemo(
    () =>
      [
        scope.organizationSlug,
        scope.organizationId ?? "",
        scope.dataroomId,
        scope.groupId ?? "",
        scope.linkId ?? "",
        scope.startDate?.toISOString() ?? "",
        scope.endDate?.toISOString() ?? "",
      ].join("|"),
    [
      scope.organizationSlug,
      scope.organizationId,
      scope.dataroomId,
      scope.groupId,
      scope.linkId,
      scope.startDate,
      scope.endDate,
    ],
  );
}

function buildAnalyticsQueryConfig<TData>(options: {
  key: string | null;
  enabled: boolean;
  liveUpdates: boolean;
  refreshInterval?: number | undefined;
}): {
  placeholderData?: ReturnType<typeof keepPreviousData<TData>>;
  refetchInterval?: number | false;
} {
  const queryConfig: {
    placeholderData?: ReturnType<typeof keepPreviousData<TData>>;
    refetchInterval?: number | false;
  } = {};

  if (options.key) {
    queryConfig.placeholderData = keepPreviousData<TData>(options.key);
  }
  if (options.refreshInterval !== undefined) {
    queryConfig.refetchInterval =
      options.enabled && options.liveUpdates ? options.refreshInterval : false;
  }

  return queryConfig;
}

function useRecentVisitsFetch(
  params: AnalyticsScope & {
    page: number;
    perPage: number;
    sortId: RecentVisitsSortId;
    sortDesc: boolean;
    viewers?: string[] | undefined;
    verifiedOnly?: boolean | undefined;
    enabled: boolean;
    cursor?: string | undefined;
  },
) {
  const timeZone = useResolvedTimezone();

  const queryParams = buildAnalyticsParams({
    timeZone,
    startDate: params.startDate,
    endDate: params.endDate,
    groupId: params.groupId,
    extra: {
      page: params.page,
      perPage: params.perPage,
      sortId: params.sortId,
      sortDesc: params.sortDesc,
      ...(params.linkId ? { linkId: params.linkId } : {}),
      ...(params.viewers?.length
        ? { viewers: JSON.stringify(params.viewers) }
        : {}),
      ...(params.verifiedOnly ? { [RECENT_VISITS_VERIFIED_KEY]: "1" } : {}),
      ...(params.cursor ? { cursor: params.cursor } : {}),
    },
  });

  const key = orgDataKey(
    params.enabled
      ? getApiRoomAnalyticsUrl(
          params.organizationSlug,
          params.dataroomId,
          "recent-visits",
          Object.keys(queryParams).length > 0 ? queryParams : undefined,
        )
      : null,
    params.organizationSlug,
    params.organizationId,
  );

  return useQuery({
    ...apiQueryOptions<RecentVisits>(
      key,
      "lib/dataroom-analytics/analyticsClient:recent-visits",
      (url, init) => fetcherSchema(url, recentVisitsResponseSchema, init),
    ),
    ...buildAnalyticsQueryConfig<RecentVisits>({
      key,
      enabled: params.enabled,
      liveUpdates: params.liveUpdates === true,
      refreshInterval: params.refreshInterval,
    }),
  });
}

function useMostVisitedFetch(
  params: AnalyticsScope & {
    page: number;
    perPage: number;
    sortId: MostVisitedSortId;
    sortDesc: boolean;
    documentName?: string | undefined;
    enabled: boolean;
  },
) {
  const timeZone = useResolvedTimezone();

  const queryParams = buildAnalyticsParams({
    timeZone,
    startDate: params.startDate,
    endDate: params.endDate,
    groupId: params.groupId,
    extra: {
      page: params.page,
      perPage: params.perPage,
      sortId: params.sortId,
      sortDesc: params.sortDesc,
      // The page envelope carries no pageCount: ask for the exact total.
      includeTotal: "true",
      ...(params.documentName ? { documentName: params.documentName } : {}),
    },
  });

  const key = orgDataKey(
    params.enabled
      ? getApiRoomAnalyticsUrl(
          params.organizationSlug,
          params.dataroomId,
          "most-visited",
          Object.keys(queryParams).length > 0 ? queryParams : undefined,
        )
      : null,
    params.organizationSlug,
    params.organizationId,
  );

  return useQuery({
    ...apiQueryOptions<MostVisited>(
      key,
      "lib/dataroom-analytics/analyticsClient:most-visited",
      (url, init) =>
        fetcherSchema(url, mostVisitedPageSchema, init).then((page) =>
          toMostVisited(page, params.perPage),
        ),
    ),
    ...buildAnalyticsQueryConfig<MostVisited>({
      key,
      enabled: params.enabled,
      liveUpdates: params.liveUpdates === true,
      refreshInterval: params.refreshInterval,
    }),
  });
}

function useRecentVisitsListQuery(scope: RecentVisitsScope) {
  const scopeKey = useAnalyticsScopeKey(scope);

  const pageKey = scope.queryKeys?.page ?? RECENT_VISITS_PAGE_KEY;
  const perPageKey = scope.queryKeys?.perPage ?? RECENT_VISITS_PER_PAGE_KEY;
  const sortKey = scope.queryKeys?.sort ?? RECENT_VISITS_SORT_KEY;
  const verifiedKey = scope.queryKeys?.verified ?? RECENT_VISITS_VERIFIED_KEY;
  const viewerKey = scope.queryKeys?.viewer ?? "viewer";
  const cursorKey = scope.queryKeys?.cursor ?? RECENT_VISITS_CURSOR_KEY;

  const { page, setPage } = useTablePageState(pageKey);
  const perPage = useTablePerPageState(
    perPageKey,
    ANALYTICS_DEFAULT_PER_PAGE,
    clampPerPage,
    ANALYTICS_MAX_PER_PAGE,
  );

  const { sort } = useTableSortState(sortKey, [
    { id: "lastVisited", desc: true },
  ]);
  const sortId = (sort[0]?.id ?? "lastVisited") as RecentVisitsSortId;
  const sortDesc = sort[0]?.desc ?? true;

  const viewers = useTableMultiFilter(viewerKey);
  const viewersKey = viewers?.join("\0") ?? "";
  const [verifiedRaw] = useQueryState(verifiedKey, verifiedParamParser);
  const verifiedOnly = verifiedRaw === VERIFIED_VALUE;

  const filterKey = useMemo(
    () =>
      [
        scopeKey,
        viewersKey,
        verifiedOnly ? "1" : "",
        sortId,
        sortDesc ? "1" : "0",
        String(perPage),
      ].join("|"),
    [scopeKey, viewersKey, verifiedOnly, sortId, sortDesc, perPage],
  );

  const { cursorForPage, rememberNextPage, clearCursors } = useTableCursor({
    cursorKey,
    page,
    scopeKey: filterKey,
  });

  useResetPageOnFilter(filterKey, page, setPage, clearCursors);

  return {
    page,
    setPage,
    perPage,
    sortId,
    sortDesc,
    viewers,
    verifiedOnly,
    cursorForPage,
    rememberNextPage,
    clearCursors,
  };
}

/** Filter options searched server-side; a separate query so typing never refetches the list. */
function useRoomFilterOptions(
  endpoint: string,
  scope: AnalyticsScope & {
    verifiedOnly?: boolean | undefined;
    enabled?: boolean | undefined;
    includeValues?: string[] | undefined;
  },
) {
  const timeZone = useResolvedTimezone();
  const { setSearch, debouncedSearch } = useOptionSearch();
  const queryParams = buildAnalyticsParams({
    timeZone,
    startDate: scope.startDate,
    endDate: scope.endDate,
    groupId: scope.groupId,
    extra: {
      ...(scope.linkId ? { linkId: scope.linkId } : {}),
      ...(scope.verifiedOnly ? { verifiedOnly: "true" } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(scope.includeValues?.length
        ? { include: JSON.stringify(scope.includeValues) }
        : {}),
    },
  });
  const key = orgDataKey(
    (scope.enabled ?? true) && scope.dataroomId
      ? getApiRoomAnalyticsUrl(
          scope.organizationSlug,
          scope.dataroomId,
          endpoint,
          Object.keys(queryParams).length > 0 ? queryParams : undefined,
        )
      : null,
    scope.organizationSlug,
    scope.organizationId,
  );
  const { data } = useQuery({
    ...apiQueryOptions<ViewerFilterOptions>(
      key,
      `hooks/query/analytics/useRoomFilterOptions:${endpoint}`,
      (url, init) =>
        fetcherSchema(url, viewerFilterOptionsResponseSchema, init),
    ),
    placeholderData: keepPreviousData<ViewerFilterOptions>(key),
  });
  return { options: data?.options ?? EMPTY_FILTER_OPTIONS, setSearch };
}

/** Viewer labels, as both the recent-visits and audit-viewers lists filter. */
export function useRoomViewerOptions(
  scope: AnalyticsScope & {
    verifiedOnly?: boolean | undefined;
    enabled?: boolean | undefined;
    includeValues?: string[] | undefined;
  },
) {
  return useRoomFilterOptions("recent-visits/viewers", scope);
}

/** Target labels for the audit viewers list. */
export function useRoomTargetOptions(
  scope: AnalyticsScope & {
    verifiedOnly?: boolean | undefined;
    enabled?: boolean | undefined;
    includeValues?: string[] | undefined;
  },
) {
  return useRoomFilterOptions("viewers/targets", scope);
}

export function useRecentVisitsTableData(scope: RecentVisitsScope) {
  const identity = useOrgQueryIdentity({
    organizationSlug: scope.organizationSlug,
    organizationId: scope.organizationId,
  });
  const resolvedScope = {
    ...scope,
    organizationSlug: identity.organizationSlug ?? scope.organizationSlug,
    organizationId: identity.organizationId ?? scope.organizationId,
  };
  const {
    page,
    setPage,
    perPage,
    sortId,
    sortDesc,
    viewers,
    verifiedOnly,
    cursorForPage,
    rememberNextPage,
    clearCursors,
  } = useRecentVisitsListQuery(resolvedScope);

  const listEnabled =
    (resolvedScope.enabled ?? true) &&
    Boolean(resolvedScope.organizationSlug || resolvedScope.organizationId) &&
    !!resolvedScope.dataroomId;

  const { data, error, isLoading, isFetching, refetch, isPlaceholderData } =
    useRecentVisitsFetch({
      ...resolvedScope,
      page,
      perPage,
      sortId,
      sortDesc,
      viewers,
      verifiedOnly,
      cursor: cursorForPage(page),
      enabled: listEnabled,
    });

  useInvalidCursorRecovery(error, clearCursors, setPage);

  useEffect(() => {
    // Placeholder data is the previous page's answer: its cursor does not
    // belong to this page.
    if (isPlaceholderData) return;
    if (data?.nextCursor) {
      rememberNextPage(page, data.nextCursor);
    }
  }, [data?.nextCursor, page, rememberNextPage, isPlaceholderData]);

  const pageCount = Math.max(data?.pageCount ?? 1, 1);
  useServedPage(
    isPlaceholderData ? undefined : data?.servedPage,
    page,
    setPage,
  );
  // Without a fresh answer there is no count to judge the page against.
  useResetPageBeyondCount(
    page,
    data && !isPlaceholderData ? pageCount : page,
    setPage,
    clearCursors,
  );

  return {
    visits: data?.visits ?? EMPTY_RECENT_VISITS,
    total: data?.total ?? 0,
    pageCount,
    perPage,
    totalDownloads: data?.totalDownloads ?? 0,
    totalUploads: data?.totalUploads ?? 0,
    uniqueViewers: data?.uniqueViewers ?? 0,
    totalDocumentsVisited: data?.totalDocumentsVisited ?? 0,
    viewers,
    sortId,
    sortDesc,
    isPending: listEnabled && isLoading,
    isFetching: listEnabled && isFetching,
    error,
    refetch,
  };
}

function useMostVisitedListQuery(scope: AnalyticsScope) {
  const scopeKey = useAnalyticsScopeKey(scope);

  const { page, setPage } = useTablePageState(MOST_VISITED_PAGE_KEY);
  const perPage = useTablePerPageState(
    MOST_VISITED_PER_PAGE_KEY,
    ANALYTICS_DEFAULT_PER_PAGE,
    clampPerPage,
    ANALYTICS_MAX_PER_PAGE,
  );

  const { sort } = useTableSortState(MOST_VISITED_SORT_KEY, [
    { id: "views", desc: true },
  ]);
  const sortId = (sort[0]?.id ?? "views") as MostVisitedSortId;
  const sortDesc = sort[0]?.desc ?? true;

  const documentNameInput = useTableTextFilterState(VISITED_NAME_KEY);
  const normalizedDocumentName = documentNameInput?.trim() || undefined;

  const filterKey = useMemo(
    () => [scopeKey, normalizedDocumentName ?? ""].join("|"),
    [scopeKey, normalizedDocumentName],
  );

  useResetPageOnFilter(filterKey, page, setPage);

  return {
    page,
    setPage,
    perPage,
    sortId,
    sortDesc,
    documentName: normalizedDocumentName,
  };
}

export function useMostVisitedTableData(scope: AnalyticsScope) {
  const identity = useOrgQueryIdentity({
    organizationSlug: scope.organizationSlug,
    organizationId: scope.organizationId,
  });
  const resolvedScope = {
    ...scope,
    organizationSlug: identity.organizationSlug ?? scope.organizationSlug,
    organizationId: identity.organizationId ?? scope.organizationId,
  };
  const { page, setPage, perPage, sortId, sortDesc, documentName } =
    useMostVisitedListQuery(resolvedScope);

  const listEnabled =
    (resolvedScope.enabled ?? true) &&
    Boolean(resolvedScope.organizationSlug || resolvedScope.organizationId) &&
    !!resolvedScope.dataroomId;

  const { data, error, isLoading, isFetching, refetch } = useMostVisitedFetch({
    ...resolvedScope,
    page,
    perPage,
    sortId,
    sortDesc,
    documentName,
    enabled: listEnabled,
  });

  const pageCount = data ? Math.max(data.pageCount, 1) : page;
  useResetPageBeyondCount(page, pageCount, setPage);

  return {
    documents: data?.documents ?? EMPTY_MOST_VISITED,
    total: data?.total ?? 0,
    pageCount,
    perPage,
    totalUniqueVisitors: data?.totalUniqueVisitors ?? 0,
    totalViews: data?.totalViews ?? 0,
    totalDownloads: data?.totalDownloads ?? 0,
    totalTimeSpentSeconds: data?.totalTimeSpentSeconds ?? 0,
    documentName,
    sortId,
    sortDesc,
    isPending: listEnabled && isLoading,
    isFetching: listEnabled && isFetching,
    error,
    refetch,
  };
}
