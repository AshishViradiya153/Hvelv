import { defined } from "@/lib/defined";

import "server-only";

import { count, db, desc, eq, gte, inArray, lt } from "@hvelv/db";
import { View } from "@hvelv/db/schema";
import { boundedPage, MAX_PER_PAGE } from "@hvelv/shared/api/pagination";

import { viewFlags } from "@/features/analytics/server/queries/shared/viewFlags";
import {
  computeVisitMetrics,
  fetchDocVisitMetrics,
  type VisitDuration,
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
import { withVisitFilters } from "@/features/content/server";
import { LINK_TYPE } from "@/lib/constants/linkTypes";
import { getViewAgreementAcceptances } from "@/lib/db/viewAgreementAcceptance";
import { formatDateForTinybird } from "@/lib/utils/text/format";

export interface LinkVisit {
  id: string;
  viewDurationTotal: number;
  viewCompletionPercentage: number;
  viewedAt: Date;
  viewId: string;
  viewerId: string | null;
  viewerName: string | null;
  viewerEmail: string | null;
  isEmailVerified: boolean;
  isInternal: boolean;
  isAgreementAccepted: boolean;
  documentId: string | null;
  documentName: string | null;
  documentPageCount: number | null;
  documentType: string | null;
  documentContentType: string | null;
  documentLength: number | null;
  versionNumber: number | null;
  versionPageCount: number | null;
  sheetNames: string[] | null;
  dataRoomId: string | null;
  isDownloadOnly: boolean;
  downloadedAt: Date | null;
  hasCustomFieldResponse: boolean;
}
export interface LinkVisitsOptions {
  linkId: string;
  organizationId: string;
  page?: number | undefined;
  perPage?: number | undefined;
  since?: Date | undefined;
  until?: Date | undefined;
  verifiedOnly?: boolean | undefined;
  viewer?: string | undefined;
  /** Keyset cursor (same convention as getDocumentVisits). Takes precedence
   * over offset pagination when present. */
  cursor?: VisitCursor | undefined;
}
export interface LinkVisits {
  visits: LinkVisit[];
  total: number;
  pageCount: number;
  servedPage: number;
  hasMultipleDocuments: boolean;
  hasMore?: boolean | undefined;
  cursor?: VisitCursor | undefined;
}
export async function getLinkVisits(
  params: LinkVisitsOptions,
): Promise<LinkVisits> {
  const {
    linkId,
    organizationId,
    page: rawPage = 1,
    perPage: rawPerPage = 10,
    since,
    until,
    verifiedOnly = false,
    viewer,
    cursor,
  } = params;
  const perPage = clampPerPage(rawPerPage, {
    defaultPerPage: 10,
    maxPerPage: MAX_PER_PAGE,
  });
  const window = boundedPage(rawPage, perPage);
  const page = window.page;
  const linkRow = await db.query.Link.findFirst({
    where: { id: linkId, organizationId },
    columns: {
      id: true,
      linkType: true,
      documentId: true,
      dataRoomId: true,
    },
    with: {
      document_documentId: {
        columns: {
          id: true,
          name: true,
          pageCount: true,
          type: true,
          contentType: true,
        },
      },
    },
  });
  const link = linkRow
    ? { ...linkRow, document: linkRow.document_documentId }
    : null;
  if (!link) {
    return {
      visits: [],
      total: 0,
      pageCount: 0,
      servedPage: 1,
      hasMultipleDocuments: false,
    };
  }
  if (link.linkType === LINK_TYPE.FILE_REQUEST_LINK) {
    return {
      visits: [],
      total: 0,
      pageCount: 0,
      servedPage: 1,
      hasMultipleDocuments: false,
    };
  }
  const document = link.document;
  const linkPageCount = document?.pageCount ?? 1;
  const scopeConds = [
    inArray(View.linkId, [linkId]),
    eq(View.organizationId, organizationId),
    eq(View.isArchived, false),
  ];
  if (since) scopeConds.push(gte(View.viewedAt, since));
  if (until) scopeConds.push(lt(View.viewedAt, until));
  const filters = { viewer, verifiedOnly };
  const scopeWhere = withVisitFilters(scopeConds, filters);
  const pageConds = [...scopeConds];
  if (cursor) {
    pageConds.push(visitKeysetDesc(cursor));
  }
  const finalWhere = withVisitFilters(pageConds, filters);
  const keysetMode = cursor != null;
  // One offset window for every list: a deep page cannot become an unbounded
  // offset scan.
  const skip = keysetMode ? 0 : listOffset(page, perPage);
  const take = keysetMode ? perPage + 1 : perPage;
  const idRowsQuery = db
    .select({ id: View.id })
    .from(View)
    .where(finalWhere)
    .orderBy(desc(View.viewedAt), desc(View.id))
    .offset(skip)
    .limit(take);
  const [totalRow, idRows, distinctDocRows] = await Promise.all([
    db
      .select({ value: count() })
      .from(View)
      .where(scopeWhere)
      .then((rows) => rows[0]?.value ?? 0),
    idRowsQuery,
    db
      .selectDistinct({ documentId: View.documentId })
      .from(View)
      .where(scopeWhere)
      .orderBy(View.documentId)
      .limit(2),
  ]);
  const hasMultipleDocuments =
    distinctDocRows.filter((row) => row.documentId !== null).length > 1;
  const hasMore = keysetMode && idRows.length > perPage;
  const ids = (hasMore ? idRows.slice(0, perPage) : idRows).map(
    (row) => row.id,
  );
  const viewRowsUnordered =
    ids.length === 0
      ? []
      : await db.query.View.findMany({
          where: { id: { in: ids } },
          columns: {
            id: true,
            viewedAt: true,
            viewerId: true,
            viewerName: true,
            viewerEmail: true,
            documentId: true,
            verified: true,
            dataRoomId: true,
            downloadedAt: true,
            isDownloadOnly: true,
          },
          with: {
            CustomFieldResponses: {
              columns: { id: true },
              limit: 1,
            },
            Viewer: {
              columns: {
                verified: true,
                isInternal: true,
              },
            },
            document: {
              columns: {
                id: true,
                name: true,
                pageCount: true,
                type: true,
                contentType: true,
              },
            },
          },
        });
  const viewById = new Map(viewRowsUnordered.map((row) => [row.id, row]));
  const viewRows = ids.flatMap((id) => {
    const row = viewById.get(id);
    return row ? [row] : [];
  });
  const total = Number(totalRow);
  const views = viewRows.map((view) => ({
    ...view,
    customFieldResponse: view.CustomFieldResponses[0] ?? null,
    viewer: view.Viewer,
  }));
  const agreementAcceptances = await getViewAgreementAcceptances(
    views.map((view) => view.id),
    organizationId,
  );
  const tinybirdSince = since ? formatDateForTinybird(since) : undefined;
  const tinybirdUntil = until ? formatDateForTinybird(until) : undefined;
  const missingDocIds = [
    ...new Set(
      views.flatMap((view) =>
        view.documentId && !view.document ? [view.documentId] : [],
      ),
    ),
  ];
  const missingDocs =
    missingDocIds.length === 0
      ? []
      : await db.query.document.findMany({
          where: { id: { in: missingDocIds }, organizationId },
          columns: {
            id: true,
            name: true,
            pageCount: true,
            type: true,
            contentType: true,
          },
        });
  const missingDocById = new Map(missingDocs.map((doc) => [doc.id, doc]));
  const viewMap = new Map(
    views.map((view) => {
      const fallbackDoc =
        view.documentId != null
          ? missingDocById.get(view.documentId)
          : undefined;
      return [
        view.id,
        {
          id: view.id,
          viewedAt: view.viewedAt,
          viewerId: view.viewerId,
          viewerName: view.viewerName,
          viewerEmail: view.viewerEmail,
          ...viewFlags(
            {
              verified: view.verified,
              Viewer: view.viewer,
            },
            agreementAcceptances.get(view.id),
          ),
          documentId: view.documentId,
          documentName: view.document?.name ?? fallbackDoc?.name ?? null,
          documentPageCount:
            view.document?.pageCount ?? fallbackDoc?.pageCount ?? null,
          documentType: view.document?.type ?? fallbackDoc?.type ?? null,
          documentContentType:
            view.document?.contentType ?? fallbackDoc?.contentType ?? null,
          dataRoomId: view.dataRoomId,
          downloadedAt: view.downloadedAt ?? null,
          isDownloadOnly: view.isDownloadOnly,
          hasCustomFieldResponse: !!view.customFieldResponse,
        },
      ];
    }),
  );
  const analyticsViews = views.filter(
    (view) => !view.isDownloadOnly && !!view.documentId,
  );
  let durationMap = new Map<string, VisitDuration>();
  let viewVersions = new Map<string, number | null>();
  let mediaFlagMap = new Map<string, boolean>();
  let versionPages = new Map<string, number | null>();
  let versionLengths = new Map<string, number | null>();
  let versionSheets = new Map<string, string[] | null>();
  if (analyticsViews.length > 0) {
    try {
      const batch = await fetchDocVisitMetrics(
        analyticsViews.flatMap((view) => {
          if (!view.documentId) return [];
          const docType =
            view.document?.type ??
            missingDocById.get(view.documentId)?.type ??
            (view.documentId === document?.id ? document.type : null);
          const docContentType =
            view.document?.contentType ??
            missingDocById.get(view.documentId)?.contentType ??
            (view.documentId === document?.id ? document.contentType : null);
          return [
            {
              id: view.id,
              documentId: view.documentId,
              documentType: docType,
              documentContentType: docContentType,
            },
          ];
        }),
        { organizationId, since: tinybirdSince, until: tinybirdUntil },
      );
      durationMap = batch.durationMap;
      viewVersions = batch.viewVersions;
      mediaFlagMap = batch.mediaFlagMap;
      versionPages = batch.versionPages;
      versionLengths = batch.versionLengths;
      versionSheets = batch.versionSheets;
    } catch (error) {
      console.error("Failed to get link visits from Tinybird:", error);
      throw error;
    }
  }
  const visits = views.map((view) => {
    const current = defined(viewMap.get(view.id));
    const isDownloadOnly = current.isDownloadOnly;
    const isRoomOnly = !!current.dataRoomId && !current.documentId;
    const isMedia = mediaFlagMap.get(view.id) ?? false;
    const viewDocId = current.documentId ?? document?.id ?? null;
    const metrics = computeVisitMetrics({
      isDownloadOnly,
      isMedia,
      isRoomOnly,
      tinybirdData:
        isDownloadOnly || isRoomOnly ? undefined : durationMap.get(view.id),
      versionNumber:
        isDownloadOnly || isRoomOnly
          ? null
          : (viewVersions.get(view.id) ?? null),
      documentId: viewDocId,
      documentType: current.documentType ?? document?.type ?? null,
      documentContentType:
        current.documentContentType ?? document?.contentType ?? null,
      documentPageCount: current.documentPageCount ?? null,
      fallbackPageCount: linkPageCount,
      versionPages,
      versionLengths,
      versionSheets,
    });
    return {
      id: current.id,
      viewDurationTotal: metrics.viewDurationTotal,
      viewCompletionPercentage: metrics.viewCompletionPercentage,
      viewedAt: current.viewedAt,
      viewId: current.id,
      viewerId: current.viewerId,
      viewerName: current.viewerName,
      viewerEmail: current.viewerEmail,
      isEmailVerified: current.isEmailVerified,
      isInternal: current.isInternal,
      isAgreementAccepted: current.isAgreementAccepted,
      documentId: current.documentId,
      documentName: current.documentName,
      documentPageCount: current.documentPageCount,
      documentType: current.documentType,
      documentContentType: current.documentContentType,
      documentLength: metrics.documentLength,
      versionNumber: metrics.versionNumber,
      versionPageCount: metrics.versionPageCount,
      sheetNames: metrics.sheetNames,
      dataRoomId: current.dataRoomId,
      isDownloadOnly: current.isDownloadOnly,
      downloadedAt: current.downloadedAt ?? null,
      hasCustomFieldResponse: current.hasCustomFieldResponse,
    };
  });
  return {
    visits,
    ...visitPagination({
      page,
      perPage,
      total,
      rows: visits,
      keyset: keysetMode ? { hasMore } : null,
    }),
    hasMultipleDocuments,
  };
}
