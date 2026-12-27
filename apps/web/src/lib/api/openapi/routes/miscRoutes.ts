import "server-only";

import {
  collectVisitsQuerySchema,
  collectVisitsResponseSchema,
  contentListQuerySchema,
  contentListResponseSchema,
  dataEnvelope,
  errorCatalogueSchema,
  inviteSettingsResponseSchema,
  viewAnalyticsQuerySchema,
  viewIdPath,
  visitLinkClicksQuerySchema,
  visitLinkClicksResponseSchema,
  visitPageDurationResponseSchema,
  visitPlaybackSegmentsResponseSchema,
  visitUserAgentResponseSchema,
  watermarkConfigsResponseSchema,
  workbenchLabelsQuerySchema,
  workbenchLabelsResponseSchema,
  type RouteEntry,
} from "../schemas";

export const miscRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/errors",
    operationId: "getErrorCatalogue",
    description:
      "Published error catalogue (RFC 9457-flavored). Public, no auth, cached 5 minutes. Every runtime error body also carries additive `type`/`title`/`status`/`detail`/`instance` alongside `code`/`message`.",
    bearer: true,
    public: true,
    responses: {
      "200": {
        description: "Error catalogue",
        schema: dataEnvelope(errorCatalogueSchema),
      },
    },
  },
  {
    method: "get",
    path: "/collect-visits",
    operationId: "listCollectVisits",
    description: "Organization collect-form visits.",
    bearer: true,
    query: collectVisitsQuerySchema,
    responses: {
      "200": {
        description: "Collect visits",
        schema: collectVisitsResponseSchema,
      },
    },
  },
  {
    method: "get",
    path: "/visits/{viewId}/user-agent",
    operationId: "getVisitUserAgent",
    description: "Device/browser/OS/geo breakdown for a view.",
    bearer: true,
    conditional: true,
    params: viewIdPath,
    query: viewAnalyticsQuerySchema,
    responses: {
      "200": {
        description: "User agent rows",
        schema: visitUserAgentResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/visits/{viewId}/link-clicks",
    operationId: "getVisitLinkClicks",
    description: "Tracked link clicks for a view.",
    bearer: true,
    conditional: true,
    params: viewIdPath,
    query: visitLinkClicksQuerySchema,
    responses: {
      "200": {
        description: "Link click rows",
        schema: visitLinkClicksResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/visits/{viewId}/page-duration",
    operationId: "getVisitPageDuration",
    description: "Per-page dwell time for a view.",
    bearer: true,
    conditional: true,
    params: viewIdPath,
    query: viewAnalyticsQuerySchema,
    responses: {
      "200": {
        description: "Page duration rows",
        schema: visitPageDurationResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/visits/{viewId}/playback-segments",
    operationId: "getVisitPlaybackSegments",
    description: "Video playback segments for a view.",
    bearer: true,
    conditional: true,
    params: viewIdPath,
    query: viewAnalyticsQuerySchema,
    responses: {
      "200": {
        description: "Playback segment rows",
        schema: visitPlaybackSegmentsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/watermark-configs",
    operationId: "listWatermarkConfigs",
    description: "Watermark preset catalog (ETag / 304).",
    bearer: true,
    conditional: true,
    responses: {
      "200": {
        description: "Watermark configs",
        schema: watermarkConfigsResponseSchema,
      },
      "304": { description: "Not modified" },
    },
  },
  {
    method: "get",
    path: "/link-invitation-settings",
    operationId: "getLinkInvitationSettings",
    description: "Organization link-invitation settings.",
    bearer: true,
    responses: {
      "200": {
        description: "Invite settings",
        schema: inviteSettingsResponseSchema,
      },
    },
  },
  {
    method: "get",
    path: "/workbench/labels",
    operationId: "getWorkbenchTabLabels",
    description: "Batched tab labels keyed by target id.",
    bearer: true,
    query: workbenchLabelsQuerySchema,
    responses: {
      "200": {
        description: "Tab labels",
        schema: workbenchLabelsResponseSchema,
      },
    },
  },
  {
    method: "get",
    path: "/content",
    operationId: "listContent",
    description: "Library/personal content nodes (offset paginated).",
    bearer: true,
    query: contentListQuerySchema,
    responses: {
      "200": {
        description: "Content nodes",
        schema: contentListResponseSchema,
      },
    },
  },
];
