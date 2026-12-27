import "server-only";

import { z } from "zod";

import {
  dataroomIdSchema,
  documentIdSchema,
  linkIdSchema,
} from "@hvelv/shared/lib/ids";

import type { AuditViewer } from "@/features/analytics/server/queries/audit-logs/auditViewers";
import type { RoomVisitDocVisit } from "@/features/analytics/server/queries/visits/docs/dataroomVisitDocuments";
import type { MostVisitedDocument } from "@/features/analytics/server/queries/visits/docs/mostVisited";
import type {
  DocumentVisitSummary,
  LinkVisit,
  RoomAuditEntry,
  RoomOverview,
  RoomVisit,
} from "@/features/analytics/server/service/analytics.service";
import { displayRoomSessionAction } from "@/features/analytics/shared/audit/auditLogTypes.ts";
import { cursorPageInfo, type CursorPage } from "@/lib/api/cursorPage";
import { booleanQuery } from "@/lib/api/queryParams";

const DOWNLOADS_DESCRIPTION =
  "Completed document downloads by viewers in the selected time period.";

export const isoDateQuery = z.iso
  .datetime({ offset: true })
  .or(z.iso.datetime())
  .optional()
  .describe("ISO-8601 datetime.");

export const verifiedOnlyQuery = booleanQuery.describe(
  "Only viewers who verified their email.",
);

const agreementAcceptedSchema = z
  .boolean()
  .describe(
    "Whether the viewer accepted the agreement via clickwrap; this is not a drawn or cryptographic signature.",
  );

export function optionalDate(value?: string): Date | undefined {
  return value ? new Date(value) : undefined;
}

export const roomOverviewSchema = z.object({
  totalViews: z
    .number()
    .int()
    .describe(
      "Session-view events: a viewer who reloads the room counts again. The visits endpoint counts distinct sessions, so the two differ by design.",
    ),
  uniqueViewers: z
    .number()
    .int()
    .describe("Distinct viewers in scope, excluding anonymous visitors."),
  documentsViewed: z
    .number()
    .int()
    .describe("Document-view events across the room in scope."),
  downloads: z.number().int().describe(DOWNLOADS_DESCRIPTION),
});

export const roomVisitSchema = z.object({
  viewId: z.string(),
  viewerId: z.string().nullable(),
  viewerName: z.string().nullable(),
  viewerEmail: z.string().nullable(),
  linkId: linkIdSchema.nullable(),
  isEmailVerified: z.boolean(),
  isInternal: z.boolean(),
  isAgreementAccepted: agreementAcceptedSchema,
  documentsVisited: z.number().int(),
  documentIds: z.array(z.string()),
  downloads: z
    .number()
    .int()
    .describe("Completed document downloads attributed to this visit session."),
  uploadCount: z.number().int(),
  firstVisited: z.string(),
  lastVisited: z.string(),
});

export const roomVisitsTotalsSchema = z.object({
  downloads: z.number().int().describe(DOWNLOADS_DESCRIPTION),
  uploads: z.number().int(),
  uniqueViewers: z.number().int(),
  documentsVisited: z.number().int(),
});

export const roomViewerSchema = z.object({
  action: z.string(),
  viewId: z.string(),
  viewerId: z.string().nullable(),
  viewerName: z.string().nullable(),
  viewerEmail: z.string().nullable(),
  visitedAt: z.string(),
  isInternal: z.boolean(),
  isEmailVerified: z.boolean(),
  targetName: z.string().nullable(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  isAgreementAccepted: agreementAcceptedSchema,
});

export const mostVisitedDocumentSchema = z.object({
  documentId: documentIdSchema,
  documentName: z.string(),
  documentType: z.string().nullable(),
  documentContentType: z.string().nullable(),
  views: z.number().int(),
  visitors: z.number().int(),
  downloads: z
    .number()
    .int()
    .describe("Completed downloads of this document in the selected period."),
  timeSpentTotal: z.number().describe("Total engagement time in seconds."),
  timeSpentAverage: z.number().describe("Average engagement time in seconds."),
  lastViewed: z.string().nullable(),
});

export const mostVisitedTotalsSchema = z.object({
  uniqueVisitors: z.number().int(),
  views: z.number().int(),
  downloads: z.number().int().describe(DOWNLOADS_DESCRIPTION),
  timeSpentSeconds: z.number().describe("Total engagement time in seconds."),
});

export const roomAuditSchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  action: z.string(),
  actorId: z.string(),
  actorType: z.string(),
  actorName: z.string(),
  viewId: z.string().nullable(),
  isEmailVerified: z.boolean(),
  isAgreementAccepted: agreementAcceptedSchema,
  targets: z
    .array(
      z.object({
        type: z.string(),
        id: z.string(),
      }),
    )
    .nullable(),
});

export const linkVisitSchema = z.object({
  viewId: z.string(),
  viewerId: z.string().nullable(),
  viewerName: z.string().nullable(),
  viewerEmail: z.string().nullable(),
  isEmailVerified: z.boolean(),
  isInternal: z.boolean(),
  isAgreementAccepted: agreementAcceptedSchema,
  viewedAt: z.string(),
  viewDurationTotal: z
    .number()
    .describe("Engagement duration in milliseconds."),
  viewCompletionPercentage: z.number(),
  documentId: documentIdSchema.nullable(),
  documentName: z.string().nullable(),
  downloadedAt: z.string().nullable(),
});

export const roomVisitDocSchema = z.object({
  viewId: z
    .string()
    .describe(
      "Document view row id within the session (not the path session `viewId`).",
    ),
  documentId: documentIdSchema,
  documentName: z.string(),
  documentType: z.string().nullable(),
  documentContentType: z.string().nullable(),
  versionNumber: z.number().int().nullable(),
  viewDurationTotal: z
    .number()
    .describe("Engagement duration in milliseconds."),
  viewCompletionPercentage: z.number(),
  viewedAt: z.string(),
  downloadedAt: z.string().nullable(),
  isDownloadOnly: z.boolean(),
});

export const documentVisitSchema = z.object({
  viewId: z.string(),
  linkId: linkIdSchema.nullable(),
  documentId: documentIdSchema,
  viewerId: z.string().nullable(),
  viewerName: z.string().nullable(),
  viewerEmail: z.string().nullable(),
  isEmailVerified: z.boolean(),
  isInternal: z.boolean(),
  isAgreementAccepted: agreementAcceptedSchema,
  viewedAt: z.string(),
  viewDurationTotal: z
    .number()
    .describe("Engagement duration in milliseconds."),
  viewCompletionPercentage: z.number(),
  versionNumber: z.number().int().nullable(),
  downloadedAt: z.string().nullable(),
  isDownloadOnly: z.boolean(),
  dataRoomId: dataroomIdSchema.nullable(),
});

export function toRoomOverview(overview: RoomOverview) {
  return {
    totalViews: overview.totalViews,
    uniqueViewers: overview.uniqueViewers,
    documentsViewed: overview.documentsViewed,
    downloads: overview.downloads,
  };
}

export function toRoomVisit(visit: RoomVisit) {
  return {
    viewId: visit.viewId,
    viewerId: visit.viewerId,
    viewerName: visit.viewerName,
    viewerEmail: visit.viewerEmail,
    linkId: visit.linkId,
    isEmailVerified: visit.isEmailVerified,
    isInternal: visit.isInternal,
    isAgreementAccepted: visit.isAgreementAccepted,
    documentsVisited: visit.documentsVisited,
    documentIds: visit.documentIds,
    downloads: visit.downloads,
    uploadCount: visit.uploadCount,
    firstVisited: visit.firstVisited.toISOString(),
    lastVisited: visit.lastVisited.toISOString(),
  };
}

export function toRoomVisitsTotals(result: {
  totalDownloads: number;
  totalUploads: number;
  uniqueViewers: number;
  totalDocumentsVisited: number;
}) {
  return {
    downloads: result.totalDownloads,
    uploads: result.totalUploads,
    uniqueViewers: result.uniqueViewers,
    documentsVisited: result.totalDocumentsVisited,
  };
}

export function toRoomViewer(
  viewer: AuditViewer,
): z.infer<typeof roomViewerSchema> {
  return {
    viewId: viewer.viewId,
    viewerId: viewer.viewerId,
    viewerName: viewer.viewerName,
    viewerEmail: viewer.viewerEmail,
    visitedAt: viewer.visitedAt,
    isInternal: viewer.isInternal,
    isEmailVerified: viewer.isEmailVerified,
    action: viewer.action,
    targetName: viewer.targetName,
    targetType: viewer.targetType,
    targetId: viewer.targetId,
    isAgreementAccepted: viewer.isAgreementAccepted,
  };
}

export function toMostVisitedDocument(doc: MostVisitedDocument) {
  return {
    documentId: doc.documentId,
    documentName: doc.documentName,
    documentType: doc.documentType,
    documentContentType: doc.documentContentType,
    views: doc.views,
    visitors: doc.visitors,
    downloads: doc.downloads,
    timeSpentTotal: doc.timeSpentTotalMs / 1000,
    timeSpentAverage: doc.timeSpentAverageMs / 1000,
    lastViewed: doc.lastViewed?.toISOString() ?? null,
  };
}

export function toMostVisitedTotals(result: {
  totalUniqueVisitors: number;
  totalViews: number;
  totalDownloads: number;
  totalTimeSpentSeconds: number;
}) {
  return {
    uniqueVisitors: result.totalUniqueVisitors,
    views: result.totalViews,
    downloads: result.totalDownloads,
    timeSpentSeconds: result.totalTimeSpentSeconds,
  };
}

export function toRoomAudit(
  entry: RoomAuditEntry,
): z.infer<typeof roomAuditSchema> {
  const source = entry.metadata?.["source"];
  return {
    id: entry.id,
    timestamp: entry.timestamp,
    // Same display-action synthesis the filters apply, so filtering by the
    // returned action value round-trips.
    action: displayRoomSessionAction(
      entry.action,
      typeof source === "string" ? source : undefined,
    ),
    actorId: entry.actorId,
    actorType: entry.actorType,
    actorName: entry.actorName,
    viewId: entry.viewId,
    isEmailVerified: entry.isEmailVerified,
    isAgreementAccepted: entry.isAgreementAccepted,
    targets: entry.targets
      ? entry.targets.map((t) => ({ type: t.type, id: t.id }))
      : null,
  };
}

export function toLinkVisit(visit: LinkVisit) {
  return {
    viewId: visit.viewId,
    viewerId: visit.viewerId,
    viewerName: visit.viewerName,
    viewerEmail: visit.viewerEmail,
    isEmailVerified: visit.isEmailVerified,
    isInternal: visit.isInternal,
    isAgreementAccepted: visit.isAgreementAccepted,
    viewedAt: visit.viewedAt.toISOString(),
    viewDurationTotal: visit.viewDurationTotal,
    viewCompletionPercentage: visit.viewCompletionPercentage,
    documentId: visit.documentId,
    documentName: visit.documentName,
    downloadedAt: visit.downloadedAt?.toISOString() ?? null,
  };
}

export function toRoomVisitDoc(visit: RoomVisitDocVisit) {
  return {
    viewId: visit.viewId,
    documentId: visit.documentId,
    documentName: visit.documentName,
    documentType: visit.documentType,
    documentContentType: visit.documentContentType,
    versionNumber: visit.versionNumber,
    viewDurationTotal: visit.viewDurationTotal,
    viewCompletionPercentage: visit.viewCompletionPercentage,
    viewedAt: visit.viewedAt.toISOString(),
    downloadedAt: visit.downloadedAt?.toISOString() ?? null,
    isDownloadOnly: visit.isDownloadOnly,
  };
}

export function toDocumentVisit(visit: DocumentVisitSummary) {
  return {
    viewId: visit.viewId,
    linkId: visit.linkId,
    documentId: visit.documentId,
    viewerId: visit.viewerId,
    viewerName: visit.viewerName,
    viewerEmail: visit.viewerEmail,
    isEmailVerified: visit.isEmailVerified,
    isInternal: visit.isInternal,
    isAgreementAccepted: visit.isAgreementAccepted,
    viewedAt: visit.viewedAt.toISOString(),
    viewDurationTotal: visit.viewDurationTotal,
    viewCompletionPercentage: visit.viewCompletionPercentage,
    versionNumber: visit.versionNumber,
    downloadedAt: visit.downloadedAt?.toISOString() ?? null,
    isDownloadOnly: visit.isDownloadOnly,
    dataRoomId: visit.dataRoomId,
  };
}

/** v1 list envelope over the pipes' opaque cursor. Forward-only by design: prevCursor stays null
 * except on most-visited (page-position cursor can step back). */
export function analyticsPage<T>(
  data: T[],
  nextCursor: string | undefined,
  prevCursor?: string | undefined,
): CursorPage<T> {
  const next = nextCursor ?? null;
  const prev = prevCursor ?? null;
  return {
    data,
    pagination: {
      nextCursor: next,
      prevCursor: prev,
      hasMore: Boolean(next),
      direction: "forward" as const,
    },
    pageInfo: cursorPageInfo(next, prev),
  };
}
