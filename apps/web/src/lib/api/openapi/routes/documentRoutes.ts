import { deviceBreakdownSchema } from "@/features/analytics/schemas/deviceBreakdown";
import { documentVisitsQuerySchema } from "@/features/analytics/server/api-v1/document-visits";
import { documentVisitSchema } from "@/features/analytics/server/api-v1/schema";
import { downloadsOverTimeSchema } from "@/features/analytics/shared/insights/downloadsOverTime";
import { playbackDropoffRowSchema } from "@/features/analytics/shared/playback/playbackDropoff";
import { linkClickMetricsSchema } from "@/features/analytics/shared/utils/analytics";
import { engagedViewersWireSchema } from "@/features/analytics/shared/viewers/documentEngagement";
import { viewerOptionSchema } from "@/features/analytics/shared/viewers/viewerFilterParams";
import { createDocumentBodySchema } from "@/features/documents/server/api-v1/create";
import { listQuerySchema as documentsListQuerySchema } from "@/features/documents/server/api-v1/list";
import { documentSchema } from "@/features/documents/server/api-v1/schema";
import { updateDocumentBodySchema } from "@/features/documents/server/api-v1/update";
import { versionsQuerySchema } from "@/features/documents/server/api-v1/versions";
import { addVersionBodySchema } from "@/features/documents/server/api-v1/versions/addVersion";
import { createDocsBulkSchema } from "@/features/documents/server/processing/executeCreateDocsBulk";
import { permsMatrixSchema } from "@/features/sharing/shared/permissions/permsTypes";

import "server-only";

import { z } from "zod";

import { cursorPageSchema } from "@/lib/api/cursorPage";
import { detailQuerySchema } from "@/lib/api/v1Resource";

import {
  analyticsPageSchema,
  avgPageDurationRowSchema,
  bulkCreateDocumentsResponseSchema,
  coreMetricsSchema,
  dataEnvelope,
  documentAcceptancesQuerySchema,
  documentAcceptancesResponseSchema,
  documentAnalyticsQuerySchema,
  documentDetailResponseSchema,
  documentEngagedViewersQuerySchema,
  documentExpandedSchema,
  documentPagesQuerySchema,
  documentPagesResponseSchema,
  documentsByIdsResponseSchema,
  documentVersionAnalyticsResponseSchema,
  documentVersionNumberPath,
  documentVersionSchema,
  documentViewerViewIdsQuerySchema,
  documentVisitRoomsResponseSchema,
  pathId,
  versionIdPath,
  versionRestoreResultSchema,
  viewsOverTimeSchema,
  type RouteEntry,
} from "../schemas";

export const documentRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/documents",
    operationId: "listDocuments",
    description:
      "Newest first; page with `limit` + `cursor`. Dataroom-scoped keys must pass `?dataroomId=`; link-scoped keys cannot list.",
    bearer: true,
    query: documentsListQuerySchema,
    responses: {
      "200": {
        description: "Documents",
        schema: cursorPageSchema(documentExpandedSchema),
      },
    },
  },
  {
    method: "get",
    path: "/documents/{id}",
    operationId: "getDocument",
    description:
      "Single document. `?expand=primaryVersion` embeds the primary version; `?fields=` projects top-level keys. Dataroom-scoped keys may only fetch documents placed in allowed rooms; link-scoped keys may only fetch the document their link targets (versions endpoints reject link-scoped keys).",
    bearer: true,
    params: pathId,
    query: detailQuerySchema,
    responses: {
      "200": {
        description: "Document",
        schema: dataEnvelope(documentExpandedSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "patch",
    path: "/documents/{id}",
    operationId: "updateDocument",
    description: "Rename or toggle downloadOnly. Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    body: updateDocumentBodySchema,
    responses: {
      "200": {
        description: "Document",
        schema: dataEnvelope(documentSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/documents/{id}/restore",
    operationId: "restoreDocument",
    description:
      "Restore a trashed library document. Requires `Idempotency-Key`. Narrowed (link/room) keys → 404.",
    bearer: true,
    requireIdempotencyKey: true,
    params: pathId,
    responses: {
      "200": {
        description: "Restored document",
        schema: dataEnvelope(documentExpandedSchema),
      },
      "404": { description: "Not found or not in trash" },
      "409": {
        description:
          "Original folder deleted (name collisions auto-resolve on restore)",
      },
    },
  },
  {
    method: "delete",
    path: "/documents/{id}",
    operationId: "deleteDocument",
    description:
      "Archive a document to trash (LIBRARY placement, matching session DELETE semantics). Requires `library:delete` and an unnarrowed key; link- and data-room-narrowed keys → 404. Returns 204.",
    bearer: true,
    params: pathId,
    responses: {
      "204": { description: "Archived" },
      "404": { description: "Not found" },
      "409": {
        description:
          "Document is an agreement; archive it from Agreements first",
      },
    },
  },
  {
    method: "post",
    path: "/documents",
    operationId: "createDocument",
    description:
      "Step 2 of an upload: turn a finished upload into a library document. The stored size must match the declared one (422 otherwise); an upload finalizes once (409 after). A failed finalize leaves the upload usable until it expires. Returns the document; `processing` versions become ready asynchronously. Requires `Idempotency-Key`. Link- and dataroom-scoped keys cannot create library documents.",
    bearer: true,
    requireIdempotencyKey: true,
    body: createDocumentBodySchema,
    responses: {
      "201": {
        description: "Created document",
        schema: dataEnvelope(documentSchema),
      },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/versions",
    operationId: "listDocumentVersions",
    description: "Versions, newest first. Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    query: versionsQuerySchema,
    responses: {
      "200": {
        description: "Versions page",
        schema: dataEnvelope(
          z.object({
            versions: z.array(documentVersionSchema),
            total: z.number().int(),
            page: z.number().int(),
            perPage: z.number().int(),
            pageCount: z.number().int(),
          }),
        ),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/documents/{id}/versions",
    operationId: "addDocumentVersion",
    description:
      "Finalize an upload (see POST /uploads) as the new primary version. Must match the document's file type (422 otherwise). Requires `Idempotency-Key`. Out-of-scope → 404.",
    bearer: true,
    requireIdempotencyKey: true,
    params: pathId,
    body: addVersionBodySchema,
    responses: {
      "201": {
        description: "Created version",
        schema: dataEnvelope(documentVersionSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/versions/{versionId}",
    operationId: "getDocumentVersion",
    description: "Single version with processing status. Out-of-scope → 404.",
    bearer: true,
    params: versionIdPath,
    responses: {
      "200": {
        description: "Document version",
        schema: dataEnvelope(documentVersionSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/documents/{id}/versions/{versionId}/restore",
    operationId: "restoreDocumentVersion",
    description:
      "Make an existing processed version primary without deleting history. Requires Business plan, `Idempotency-Key` and `If-Match`. Narrowed (link/room) keys → 404. Agreements and pending submissions → 409.",
    bearer: true,
    requireIdempotencyKey: true,
    params: versionIdPath,
    responses: {
      "200": {
        description: "Version restore result",
        schema: dataEnvelope(versionRestoreResultSchema),
      },
      "400": { description: "Missing If-Match" },
      "403": { description: "Plan gate: Business or higher required" },
      "404": { description: "Not found" },
      "409": { description: "Version is not restorable" },
      "412": { description: "Stale If-Match" },
      "422": {
        description:
          "Idempotency key reused with a different body or on a secret-bearing response",
      },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/visits",
    operationId: "listDocumentVisits",
    description:
      "Visits for a document. Dataroom-scoped keys only see visits whose `dataRoomId` is in the key allowlist (and only documents present in an allowed room); link-scoped keys → 404 (use GET /links/{id}/visits). Optional `since`/`until` are ISO-8601.",
    bearer: true,
    params: pathId,
    query: documentVisitsQuerySchema,
    responses: {
      "200": {
        description: "Document visits",
        schema: analyticsPageSchema(documentVisitSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/by-ids",
    operationId: "listDocumentsByIds",
    description: "Accessible documents by id (ETag / 304).",
    bearer: true,
    conditional: true,
    query: z.object({
      ids: z
        .string()
        .min(1)
        .describe("Comma-separated document ids (max 100)."),
    }),
    responses: {
      "200": {
        description: "Documents by id",
        schema: documentsByIdsResponseSchema,
      },
      "304": { description: "Not modified" },
    },
  },
  {
    method: "get",
    path: "/documents/count",
    operationId: "getDocumentCount",
    description: "Organization document placement count.",
    bearer: true,
    responses: {
      "200": {
        description: "Count",
        schema: dataEnvelope(z.object({ count: z.number().int() })),
      },
    },
  },
  {
    method: "post",
    path: "/documents/bulk",
    operationId: "createDocumentsBulk",
    description:
      "Create documents from already-uploaded objects. Requires `Idempotency-Key`.",
    bearer: true,
    requireIdempotencyKey: true,
    body: createDocsBulkSchema,
    responses: {
      "201": {
        description: "Created",
        schema: bulkCreateDocumentsResponseSchema,
      },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/pages",
    operationId: "getDocumentPages",
    description: "Rendered page list with signed URLs.",
    bearer: true,
    params: pathId,
    query: documentPagesQuerySchema,
    responses: {
      "200": {
        description: "Pages",
        schema: documentPagesResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/preview",
    operationId: "getDocumentPreview",
    description: "Inline preview stream for a document version.",
    bearer: true,
    conditional: true,
    params: pathId,
    query: z.object({
      trashed: z
        .enum(["1", "0"])
        .optional()
        .describe("`1` includes trashed documents."),
      dataroomId: z.string().optional(),
    }),
    header: z.object({
      Range: z.string().optional(),
      "If-Range": z.string().optional(),
    }),
    responses: {
      "200": {
        description: "Preview stream",
        content: { "*/*": {} },
      },
      "206": {
        description: "Partial preview stream",
        content: { "*/*": {} },
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/permissions",
    operationId: "getDocumentPermissions",
    description: "Per-node permission matrix for a document.",
    bearer: true,
    params: pathId,
    query: z.object({
      dataroomId: z.string().optional(),
      permLinksPage: z.coerce.number().int().min(1).optional(),
      permLinksPerPage: z.coerce.number().int().min(1).max(50).optional(),
      permGroupsPage: z.coerce.number().int().min(1).optional(),
      permGroupsPerPage: z.coerce.number().int().min(1).max(50).optional(),
    }),
    responses: {
      "200": {
        description: "Permission matrix",
        schema: dataEnvelope(permsMatrixSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/acceptances",
    operationId: "listDocumentAcceptances",
    description: "Agreement acceptances for a document.",
    bearer: true,
    params: pathId,
    query: documentAcceptancesQuerySchema,
    responses: {
      "200": {
        description: "Acceptances",
        schema: documentAcceptancesResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/visit-rooms",
    operationId: "listDocumentVisitRooms",
    description: "Datarooms this document was viewed in.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Visit rooms",
        schema: documentVisitRoomsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/link-clicks",
    operationId: "getDocumentLinkClicks",
    description: "Tracked link-click metrics for a document.",
    bearer: true,
    params: pathId,
    query: documentAnalyticsQuerySchema,
    responses: {
      "200": {
        description: "Link click metrics",
        schema: dataEnvelope(linkClickMetricsSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/analytics/engaged-viewers",
    operationId: "getDocumentEngagedViewers",
    description: "getDocumentEngagedViewers.",
    bearer: true,
    params: pathId,
    query: documentEngagedViewersQuerySchema,
    responses: {
      "200": {
        description: "Engaged viewers",
        schema: dataEnvelope(engagedViewersWireSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/analytics/viewers",
    operationId: "listDocumentAnalyticsViewers",
    description: "listDocumentAnalyticsViewers.",
    bearer: true,
    params: pathId,
    query: documentAnalyticsQuerySchema,
    responses: {
      "200": {
        description: "Viewer options",
        schema: dataEnvelope(
          z.object({ viewers: z.array(viewerOptionSchema) }),
        ),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/version/{versionNumber}/analytics",
    operationId: "getDocumentVersionAnalytics",
    description: "getDocumentVersionAnalytics.",
    bearer: true,
    params: documentVersionNumberPath,
    query: documentAnalyticsQuerySchema,
    responses: {
      "200": {
        description: "Version analytics",
        schema: documentVersionAnalyticsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/version/{versionNumber}/average-page-duration",
    operationId: "getVersionAveragePageDuration",
    description: "getVersionAveragePageDuration.",
    bearer: true,
    params: documentVersionNumberPath,
    query: documentAnalyticsQuerySchema,
    responses: {
      "200": {
        description: "Average page duration",
        schema: dataEnvelope(z.array(avgPageDurationRowSchema)),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/version/{versionNumber}/breakdown",
    operationId: "getVersionBreakdown",
    description: "getVersionBreakdown.",
    bearer: true,
    params: documentVersionNumberPath,
    query: documentAnalyticsQuerySchema,
    responses: {
      "200": {
        description: "Device breakdown",
        schema: dataEnvelope(deviceBreakdownSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/version/{versionNumber}/core-metrics",
    operationId: "getVersionCoreMetrics",
    description: "getVersionCoreMetrics.",
    bearer: true,
    params: documentVersionNumberPath,
    query: documentAnalyticsQuerySchema,
    responses: {
      "200": {
        description: "Core metrics",
        schema: dataEnvelope(coreMetricsSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/version/{versionNumber}/downloads-over-time",
    operationId: "getDocumentDownloadsOverTime",
    description: "getDocumentDownloadsOverTime.",
    bearer: true,
    params: documentVersionNumberPath,
    query: documentAnalyticsQuerySchema,
    responses: {
      "200": {
        description: "Downloads over time",
        schema: dataEnvelope(downloadsOverTimeSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/version/{versionNumber}/playback-dropoff",
    operationId: "getVersionPlaybackDropoff",
    description: "getVersionPlaybackDropoff.",
    bearer: true,
    params: documentVersionNumberPath,
    query: documentAnalyticsQuerySchema,
    responses: {
      "200": {
        description: "Playback dropoff",
        schema: dataEnvelope(z.array(playbackDropoffRowSchema)),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/version/{versionNumber}/views-over-time",
    operationId: "getDocumentViewsOverTime",
    description: "getDocumentViewsOverTime.",
    bearer: true,
    params: documentVersionNumberPath,
    query: documentAnalyticsQuerySchema,
    responses: {
      "200": {
        description: "Views over time",
        schema: dataEnvelope(viewsOverTimeSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/detail",
    operationId: "getDocumentDetail",
    description: "Rich dashboard document DTO (fat detail shape).",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Document detail",
        schema: documentDetailResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/documents/{id}/analytics/viewer-view-ids",
    operationId: "listDocumentViewerViewIds",
    description:
      "View ids for selected viewers (requires viewerEmails or verifiedOnly).",
    bearer: true,
    params: pathId,
    query: documentViewerViewIdsQuerySchema,
    responses: {
      "200": {
        description: "View ids",
        schema: dataEnvelope(z.object({ viewIds: z.array(z.string()) })),
      },
      "404": { description: "Not found" },
    },
  },
];
