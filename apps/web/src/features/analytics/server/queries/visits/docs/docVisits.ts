import { defined } from "@/lib/defined";

import "server-only";

import {
  count,
  db,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  notInArray,
} from "@hvelv/db";
import { View } from "@hvelv/db/schema";
import { boundedPage, MAX_PER_PAGE } from "@hvelv/shared/api/pagination";

import {
  computeVisitMetrics,
  mergeVersionNumber,
  mergeVisitDuration,
} from "@/features/analytics/server/queries/visits/docs/multiDocViewAnalytics";
import { visitPagination } from "@/features/analytics/server/queries/visits/pagination";
import {
  visitKeysetDesc,
  type VisitCursor,
} from "@/features/analytics/server/queries/visits/visitCursor";
import {
  clampPerPage,
  listOffset,
} from "@/features/analytics/shared/dataroom/reads/analytics";
import { getDocumentTypeFlags } from "@/features/analytics/shared/utils/analytics.ts";
import { withVisitFilters } from "@/features/content/server";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { getViewAgreementAcceptances } from "@/lib/db/viewAgreementAcceptance";
import { isVerifiedVisit } from "@/lib/db/viewScope";
import {
  CHUNK_CONCURRENCY,
  flatMapViewIdChunks,
} from "@/lib/tinybird/chunkedViewIds";
import {
  getDocumentVisitsByView,
  getVideoVisitsByView,
} from "@/lib/tinybird/pipes";
import type { JsonValue } from "@/lib/types/jsonValue";
import { formatDateForTinybird } from "@/lib/utils/text/format";

export interface DocumentVisit {
  id: string;
  name: string;
  viewDurationTotal: number;
  viewCompletionPercentage: number;
  viewedAt: Date;
  viewId: string;
  linkId: string;
  viewerName: string | null;
  viewerEmail: string | null;
  isEmailVerified: boolean;
  isInternal: boolean;
  isAgreementAccepted: boolean;
  documentId: string;
  documentPageCount: number | null;
  documentType: string | null;
  documentContentType: string | null;
  documentLength: number | null;
  versionNumber: number | null;
  versionPageCount: number | null;
  sheetNames: string[] | null;
  downloadedAt: Date | null;
  isDownloadOnly: boolean;
  dataRoomId: string | null;
  hasCustomFieldResponse: boolean;
  viewerId: string | null;
  dataroomGroupId: string | null;
  agreementAcceptanceId: string | null;
  agreementAcceptedAt: Date | null;
  customFieldResponseId: string | null;
  customFieldSubmittedAt: Date | null;
  customFieldData: JsonValue | null;
}
export interface DocumentVisitSummary {
  viewId: string;
  linkId: string | null;
  documentId: string;
  viewDurationTotal: number;
  viewCompletionPercentage: number;
  viewedAt: Date;
  viewerId: string | null;
  viewerName: string | null;
  viewerEmail: string | null;
  isEmailVerified: boolean;
  isInternal: boolean;
  isAgreementAccepted: boolean;
  documentPageCount: number | null;
  documentType: string | null;
  documentContentType: string | null;
  documentLength: number | null;
  versionNumber: number | null;
  versionPageCount: number | null;
  sheetNames: string[] | null;
  downloadedAt: Date | null;
  isDownloadOnly: boolean;
  dataRoomId: string | null;
  hasCustomFieldResponse: boolean;
}
export interface DocumentVisitsOptions {
  documentId: string;
  organizationId: string;
  page?: number | undefined;
  perPage?: number | undefined;
  since?: Date | undefined;
  until?: Date | undefined;
  verifiedOnly?: boolean | undefined;
  viewer?: string | undefined;
  downloadedOnly?: boolean | undefined;
  agreementOnly?: boolean | undefined;
  internalOnly?: boolean | undefined;
  cursor?: VisitCursor | undefined;
  incremental?: boolean | undefined;
  clientList?: boolean | undefined;
  dataRoomIds?: string[] | undefined;
  /** Rooms the reader is excluded from; visits there are hidden. */
  excludedDataRoomIds: string[];
}
export interface DocumentVisits {
  visits: DocumentVisit[];
  total: number;
  pageCount: number;
  servedPage: number;
  hasMore?: boolean | undefined;
  cursor?: VisitCursor | undefined;
}
export interface DocumentVisitSummaries {
  visits: DocumentVisitSummary[];
  total: number;
  pageCount: number;
  servedPage: number;
  hasMore?: boolean | undefined;
  cursor?: VisitCursor | undefined;
}
type DocVisitViewRow = {
  id: string;
  linkId: string | null;
  viewedAt: Date;
  viewerName: string | null;
  viewerEmail: string | null;
  verified: boolean;
  viewerId: string | null;
  groupId: string | null;
  dataRoomId: string | null;
  downloadedAt: Date | null;
  isDownloadOnly: boolean;
  CustomFieldResponses: Array<{
    id: string;
    data: unknown;
    createdAt: Date;
  }>;
  Viewer: {
    isInternal: boolean;
    verified: boolean;
  } | null;
};
type ViewEntryClient = {
  id: string;
  linkId: string | null;
  viewedAt: Date;
  viewerId: string | null;
  viewerName: string | null;
  viewerEmail: string | null;
  isEmailVerified: boolean;
  isInternal: boolean;
  isAgreementAccepted: boolean;
  dataRoomId: string | null;
  downloadedAt: Date | null;
  isDownloadOnly: boolean;
  hasCustomFieldResponse: boolean;
};
type ViewEntryFull = ViewEntryClient & {
  viewerId: string | null;
  dataroomGroupId: string | null;
  agreementAcceptanceId: string | null;
  agreementAcceptedAt: Date | null;
  customFieldResponseId: string | null;
  customFieldSubmittedAt: Date | null;
  customFieldData: JsonValue | null;
};
async function enrichWithTinybird(
  visitsToProcess: DocVisitViewRow[],
  document: {
    id: string;
    name: string;
    pageCount: number | null;
    type: string | null;
    contentType: string | null;
  },
  documentId: string,
  organizationId: string,
  since: Date | undefined,
  until: Date | undefined,
  isMediaDoc: boolean,
  linkPageCount: number,
  clientList: boolean,
): Promise<{
  visits: DocumentVisit[] | DocumentVisitSummary[];
}> {
  const tinybirdSince = since ? formatDateForTinybird(since) : undefined;
  const tinybirdUntil = until ? formatDateForTinybird(until) : undefined;
  const agreementAcceptances = await getViewAgreementAcceptances(
    visitsToProcess.map((view) => view.id),
    organizationId,
  );
  const viewMap = new Map<string, ViewEntryClient | ViewEntryFull>(
    visitsToProcess.map((view) => {
      const agreementAcceptance = agreementAcceptances.get(view.id) ?? null;
      if (clientList) {
        const custom = view.CustomFieldResponses[0] ?? null;
        const entry: ViewEntryClient = {
          id: view.id,
          linkId: view.linkId,
          viewedAt: view.viewedAt,
          viewerId: view.viewerId,
          viewerName: view.viewerName,
          viewerEmail: view.viewerEmail,
          isEmailVerified: isVerifiedVisit(view),
          isInternal: view.Viewer?.isInternal ?? false,
          isAgreementAccepted:
            agreementAcceptance?.isAgreementAccepted ?? false,
          dataRoomId: view.dataRoomId,
          downloadedAt: view.downloadedAt ?? null,
          isDownloadOnly: view.isDownloadOnly,
          hasCustomFieldResponse: !!custom,
        };
        return [view.id, entry] as const;
      }
      const customFull = view.CustomFieldResponses[0] ?? null;
      const entry: ViewEntryFull = {
        id: view.id,
        linkId: view.linkId,
        viewedAt: view.viewedAt,
        viewerName: view.viewerName,
        viewerEmail: view.viewerEmail,
        isEmailVerified: isVerifiedVisit(view),
        isInternal: view.Viewer?.isInternal ?? false,
        isAgreementAccepted: agreementAcceptance?.isAgreementAccepted ?? false,
        dataRoomId: view.dataRoomId,
        downloadedAt: view.downloadedAt ?? null,
        isDownloadOnly: view.isDownloadOnly,
        hasCustomFieldResponse: !!customFull,
        viewerId: view.viewerId,
        dataroomGroupId: view.groupId,
        agreementAcceptanceId:
          agreementAcceptance?.agreementAcceptanceId ?? null,
        agreementAcceptedAt: agreementAcceptance?.agreementAcceptedAt ?? null,
        customFieldResponseId: customFull?.id ?? null,
        customFieldSubmittedAt: customFull?.createdAt ?? null,
        customFieldData: (customFull?.data ?? null) as JsonValue | null,
      };
      return [view.id, entry] as const;
    }),
  );
  const durationMap = new Map<
    string,
    {
      sumDuration: number;
      uniqueDuration: number;
      uniquePagesCount?: number | undefined;
    }
  >();
  const viewVersions = new Map<string, number | null>();
  const analyticsViews = visitsToProcess.filter((view) => !view.isDownloadOnly);
  const analyticsViewIds = analyticsViews.map(
    (analyticsView) => analyticsView.id,
  );
  if (analyticsViewIds.length > 0 && documentId) {
    const fetchChunk = async (
      viewIds: string[],
    ): Promise<
      Array<{
        viewId: string;
        sumDuration: number;
        uniqueDuration?: number | undefined;
        uniquePagesCount?: number | undefined;
        versionNumber?: number | undefined;
      }>
    > => {
      const tinybirdQuery = {
        organizationId,
        viewIds,
        ...(tinybirdSince && { since: tinybirdSince }),
        ...(tinybirdUntil && { until: tinybirdUntil }),
      };
      try {
        const response = isMediaDoc
          ? await getVideoVisitsByView(tinybirdQuery)
          : await getDocumentVisitsByView(tinybirdQuery);
        return response.data;
      } catch (error) {
        console.error("Failed to get document visits from Tinybird:", error);
        throw error;
      }
    };
    const chunkRows = await flatMapViewIdChunks(
      analyticsViewIds,
      fetchChunk,
      CHUNK_CONCURRENCY,
    );
    for (const item of chunkRows) {
      durationMap.set(
        item.viewId,
        mergeVisitDuration(durationMap.get(item.viewId), item, !isMediaDoc),
      );
      viewVersions.set(
        item.viewId,
        mergeVersionNumber(
          viewVersions.get(item.viewId),
          "versionNumber" in item && item.versionNumber !== undefined
            ? item.versionNumber
            : null,
        ),
      );
    }
  }
  const versionNums = Array.from(
    new Set(
      Array.from(viewVersions.values()).filter((v): v is number => v !== null),
    ),
  );
  const versionPages = new Map<number, number | null>();
  const versionLengths = new Map<number, number | null>();
  const versionSheets = new Map<number, string[] | null>();
  if (versionNums.length > 0) {
    try {
      const versions = await db.query.DocumentVersion.findMany({
        where: { documentId, versionNumber: { in: versionNums } },
        columns: {
          versionNumber: true,
          pageCount: true,
          length: true,
          sheetsName: true,
        },
      });
      for (const ver of versions) {
        if (!isMediaDoc) {
          versionPages.set(ver.versionNumber, ver.pageCount);
        }
        versionLengths.set(ver.versionNumber, isMediaDoc ? ver.length : null);
        versionSheets.set(
          ver.versionNumber,
          (ver.sheetsName?.length ?? 0) > 0 ? ver.sheetsName : null,
        );
      }
    } catch (error) {
      console.error("Failed to get version data:", error);
      throw error;
    }
  }
  const versionPagesByDoc = new Map<string, number | null>();
  const versionLengthsByDoc = new Map<string, number | null>();
  const versionSheetsByDoc = new Map<string, string[] | null>();
  for (const [vn, pages] of versionPages) {
    versionPagesByDoc.set(`${documentId}:${vn}`, pages);
  }
  for (const [vn, length] of versionLengths) {
    versionLengthsByDoc.set(`${documentId}:${vn}`, length);
  }
  for (const [vn, sheets] of versionSheets) {
    versionSheetsByDoc.set(`${documentId}:${vn}`, sheets);
  }
  const visits = visitsToProcess.map((view) => {
    const current = defined(viewMap.get(view.id));
    const isDownloadOnly = current.isDownloadOnly;
    const metrics = computeVisitMetrics({
      isDownloadOnly,
      isMedia: isMediaDoc,
      tinybirdData: isDownloadOnly ? undefined : durationMap.get(view.id),
      versionNumber: isDownloadOnly
        ? null
        : (viewVersions.get(view.id) ?? null),
      documentId,
      documentType: document.type,
      documentContentType: document.contentType,
      documentPageCount: linkPageCount,
      versionPages: versionPagesByDoc,
      versionLengths: versionLengthsByDoc,
      versionSheets: versionSheetsByDoc,
    });
    const {
      viewDurationTotal,
      viewCompletionPercentage: completion,
      versionNumber,
      versionPageCount,
      sheetNames,
      documentLength,
    } = metrics;
    if (clientList) {
      const d = current;
      return {
        viewId: d.id,
        linkId: d.linkId ?? null,
        documentId: document.id,
        viewDurationTotal,
        viewCompletionPercentage: completion,
        viewedAt: d.viewedAt,
        viewerId: d.viewerId,
        viewerName: d.viewerName,
        viewerEmail: d.viewerEmail,
        isEmailVerified: d.isEmailVerified,
        isInternal: d.isInternal,
        isAgreementAccepted: d.isAgreementAccepted,
        documentPageCount: linkPageCount,
        documentType: document.type,
        documentContentType: document.contentType,
        documentLength,
        versionNumber,
        versionPageCount,
        sheetNames,
        downloadedAt: d.downloadedAt ?? null,
        isDownloadOnly,
        dataRoomId: d.dataRoomId,
        hasCustomFieldResponse: d.hasCustomFieldResponse,
      } satisfies DocumentVisitSummary;
    }
    const full = current as ViewEntryFull;
    return {
      id: full.id,
      name: document.name,
      viewDurationTotal,
      viewCompletionPercentage: completion,
      viewedAt: full.viewedAt,
      viewId: full.id,
      linkId: full.linkId,
      viewerName: full.viewerName,
      viewerEmail: full.viewerEmail,
      isEmailVerified: full.isEmailVerified,
      isInternal: full.isInternal,
      isAgreementAccepted: full.isAgreementAccepted,
      documentId: document.id,
      documentPageCount: linkPageCount,
      documentType: document.type,
      documentContentType: document.contentType,
      documentLength,
      versionNumber,
      versionPageCount,
      sheetNames,
      downloadedAt: full.downloadedAt ?? null,
      isDownloadOnly,
      dataRoomId: full.dataRoomId,
      hasCustomFieldResponse: full.hasCustomFieldResponse,
      viewerId: full.viewerId,
      dataroomGroupId: full.dataroomGroupId,
      agreementAcceptanceId: full.agreementAcceptanceId,
      agreementAcceptedAt: full.agreementAcceptedAt,
      customFieldResponseId: full.customFieldResponseId,
      customFieldSubmittedAt: full.customFieldSubmittedAt,
      customFieldData: full.customFieldData,
    };
  });
  return { visits };
}
export async function getDocumentVisits(
  params: DocumentVisitsOptions & {
    clientList: true;
  },
): Promise<DocumentVisitSummaries>;
export async function getDocumentVisits(
  params: DocumentVisitsOptions & {
    clientList?: false | undefined;
  },
): Promise<DocumentVisits>;
export async function getDocumentVisits(
  params: DocumentVisitsOptions,
): Promise<DocumentVisits | DocumentVisitSummaries> {
  const {
    documentId,
    organizationId,
    page: rawPage = 1,
    perPage: rawPerPage = 10,
    since,
    until,
    verifiedOnly = false,
    viewer,
    downloadedOnly = false,
    agreementOnly = false,
    internalOnly = false,
    cursor,
    incremental = false,
    clientList = false,
    dataRoomIds,
    excludedDataRoomIds,
  } = params;
  const perPage = clampPerPage(rawPerPage, {
    defaultPerPage: 10,
    maxPerPage: MAX_PER_PAGE,
  });
  const window = boundedPage(rawPage, perPage);
  const page = window.page;
  const doc = await db.query.document.findFirst({
    where: { id: documentId, organizationId, status: "active" },
    columns: {
      id: true,
      name: true,
      pageCount: true,
      type: true,
      contentType: true,
    },
  });
  if (!doc) {
    return {
      visits: [],
      total: 0,
      pageCount: 0,
      servedPage: 1,
    };
  }
  const isMediaDoc = getDocumentTypeFlags(
    doc.type,
    doc.contentType,
  ).isAudioOrVideo;
  const linkPageCount = doc.pageCount ?? 1;
  const scopeConds = [
    eq(View.documentId, documentId),
    eq(View.organizationId, organizationId),
    eq(View.isArchived, false),
  ];
  if (dataRoomIds?.length) {
    scopeConds.push(inArray(View.dataRoomId, dataRoomIds));
  }
  if (excludedDataRoomIds.length) {
    scopeConds.push(
      orAll(
        isNull(View.dataRoomId),
        notInArray(View.dataRoomId, excludedDataRoomIds),
      ),
    );
  }
  const rangeConds = [];
  if (since) rangeConds.push(gte(View.viewedAt, since));
  if (until) rangeConds.push(lt(View.viewedAt, until));
  if (rangeConds.length) scopeConds.push(andAll(...rangeConds));
  const filters = {
    viewer,
    verifiedOnly,
    downloadedOnly,
    agreementOnly,
    internalOnly,
  };
  const scopeWhere = withVisitFilters(scopeConds, filters);
  const keyset = cursor ?? null;
  const pageConds = [...scopeConds];
  if (keyset) {
    pageConds.push(visitKeysetDesc(keyset));
  }
  const finalWhere = withVisitFilters(pageConds, filters);
  const keysetMode = keyset != null;
  // One offset window for every list: the pager stops at the same row, and a
  // deep page cannot turn into an unbounded offset scan.
  const skip = keysetMode ? 0 : listOffset(page, perPage);
  const take = keysetMode ? perPage + 1 : perPage;
  const viewColumns = {
    id: true,
    linkId: true,
    viewedAt: true,
    viewerName: true,
    viewerEmail: true,
    verified: true,
    viewerId: true,
    groupId: true,
    dataRoomId: true,
    downloadedAt: true,
    isDownloadOnly: true,
  } as const;
  const viewWith = {
    CustomFieldResponses: {
      columns: { id: true, data: true, createdAt: true },
      limit: 1,
    },
    Viewer: { columns: { isInternal: true, verified: true } },
  } as const;
  const fetchViews = async () => {
    const idRows = await db
      .select({ id: View.id })
      .from(View)
      .where(finalWhere)
      .orderBy(desc(View.viewedAt), desc(View.id))
      .offset(skip)
      .limit(take);
    const ids = idRows.map((row) => row.id);
    if (ids.length === 0) return [];
    const rows = await db.query.View.findMany({
      where: { id: { in: ids } },
      columns: viewColumns,
      with: viewWith,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id) => {
      const row = byId.get(id);
      return row ? [row] : [];
    });
  };
  const [totalRow, views] = incremental
    ? [0, await fetchViews()]
    : await Promise.all([
        db
          .select({ value: count() })
          .from(View)
          .where(scopeWhere)
          .then((rows) => rows[0]?.value ?? 0),
        fetchViews(),
      ]);
  const total = Number(totalRow);
  let hasMore = false;
  let visitsToProcess = views;
  if (keysetMode && views.length > perPage) {
    hasMore = true;
    visitsToProcess = views.slice(0, perPage);
  }
  const { visits } = await enrichWithTinybird(
    visitsToProcess,
    doc,
    documentId,
    organizationId,
    since,
    until,
    isMediaDoc,
    linkPageCount,
    clientList,
  );
  const pagination = visitPagination({
    page,
    perPage,
    total: incremental ? visits.length : total,
    rows: visits,
    keyset: keysetMode ? { hasMore } : null,
    incremental,
  });
  if (clientList) {
    return {
      visits: visits as DocumentVisitSummary[],
      ...pagination,
    };
  }
  return {
    visits: visits as DocumentVisit[],
    ...pagination,
  };
}
