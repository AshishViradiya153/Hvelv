import { linkVisitsQuerySchema } from "@/features/analytics/server/api-v1/link-visits";
import { linkVisitSchema } from "@/features/analytics/server/api-v1/schema";
import { createLinkBodySchema } from "@/features/links/server/api-v1/create";
import { listQuerySchema as linksListQuerySchema } from "@/features/links/server/api-v1/list";
import { linkSchema } from "@/features/links/server/api-v1/schema";
import { updateLinkBodySchema } from "@/features/links/server/api-v1/update";
import { createInvitationBodySchema } from "@/features/sharing/server/invitations/api-v1/create";
import { invitationSchema } from "@/features/sharing/server/invitations/api-v1/schema";
import { linkPermissionSchema } from "@/features/sharing/server/permissions/api-v1/schema";
import { updatePermissionsBodySchema } from "@/features/sharing/server/permissions/api-v1/update";

import "server-only";

import { z } from "zod";

import { retargetLinkDocumentSchema } from "@hvelv/shared/api/schemas/v1-writes";

import { cursorPageSchema } from "@/lib/api/cursorPage";
import { detailQuerySchema } from "@/lib/api/v1Resource";

import {
  analyticsPageSchema,
  collectVisitsQuerySchema,
  collectVisitsResponseSchema,
  dataEnvelope,
  linkCustomFieldResponseSchema,
  linkCustomFieldResponsesResponseSchema,
  linkDetailResponseSchema,
  linkExpandedSchema,
  linkInvitationCampaignResponseSchema,
  linkInvitationCampaignsResponseSchema,
  linkInvitationListResponseSchema,
  linkInvitationTemplateResponseSchema,
  linkInvitationTemplatesResponseSchema,
  linkSlugAvailabilityResponseSchema,
  linkViewsCountResponseSchema,
  pathId,
  type RouteEntry,
} from "../schemas";

export const linkRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/links",
    operationId: "listLinks",
    description:
      "Newest first; page with `limit` + `cursor`. Dataroom-scoped keys must pass `?dataroomId=`; link-scoped keys cannot list.",
    bearer: true,
    query: linksListQuerySchema,
    responses: {
      "200": {
        description: "Links",
        schema: cursorPageSchema(linkExpandedSchema),
      },
    },
  },
  {
    method: "get",
    path: "/links/{id}",
    operationId: "getLink",
    description:
      "Single link, identical representation to list rows. `?expand=document,dataroom` embeds slim sub-objects; `?fields=` projects top-level keys. Link-scoped keys may only fetch their own ids.",
    bearer: true,
    params: pathId,
    query: detailQuerySchema,
    responses: {
      "200": { description: "Link", schema: dataEnvelope(linkExpandedSchema) },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/links",
    operationId: "createLink",
    description:
      "Create a document or dataroom link. Requires `Idempotency-Key`. Dataroom-scoped keys may only create into allowed rooms; link-scoped keys cannot create.",
    bearer: true,
    requireIdempotencyKey: true,
    body: createLinkBodySchema,
    responses: {
      "201": {
        description: "Created link",
        schema: dataEnvelope(linkSchema),
      },
    },
  },
  {
    method: "patch",
    path: "/links/{id}",
    operationId: "updateLink",
    description:
      "Update link fields (including `isArchived`). Link-scoped keys may only patch their own ids.",
    bearer: true,
    params: pathId,
    body: updateLinkBodySchema,
    responses: {
      "200": { description: "Link", schema: dataEnvelope(linkSchema) },
      "404": { description: "Not found" },
    },
  },
  {
    method: "delete",
    path: "/links/{id}",
    operationId: "deleteLink",
    description: "Archive a link (soft-delete). Returns 204.",
    bearer: true,
    params: pathId,
    responses: {
      "204": { description: "Archived" },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/links/{id}/permissions",
    operationId: "getLinkPermissions",
    description:
      "Explicit node grants for a dataroom link. Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Link permissions",
        schema: dataEnvelope(z.array(linkPermissionSchema)),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "patch",
    path: "/links/{id}/permissions",
    operationId: "updateLinkPermissions",
    description:
      "Batch-apply link permissions (default grants delete the row). Returns the resulting grants plus an update count.",
    bearer: true,
    params: pathId,
    body: updatePermissionsBodySchema,
    responses: {
      "200": {
        description: "Updated link permissions",
        schema: z.object({
          data: z.array(linkPermissionSchema),
          meta: z.object({ updated: z.number().int() }),
        }),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/links/{id}/invitations",
    operationId: "createInvitation",
    description:
      "Invite recipients to a link (sends immediately). Requires `Idempotency-Key`. Out-of-scope → 404.",
    bearer: true,
    requireIdempotencyKey: true,
    params: pathId,
    body: createInvitationBodySchema,
    responses: {
      "201": {
        description: "Created invitation campaign",
        schema: dataEnvelope(invitationSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/links/{id}/visits",
    operationId: "listLinkVisits",
    description:
      "Visits for a link. Dataroom-scoped keys only see links in allowed rooms.",
    bearer: true,
    params: pathId,
    query: linkVisitsQuerySchema,
    responses: {
      "200": {
        description: "Link visits",
        schema: analyticsPageSchema(linkVisitSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/links/{id}/retarget",
    operationId: "retargetLink",
    description:
      "Point a link at a different library document. URL identity and access settings stay the same; dataroom links cascade to child links. Requires `Idempotency-Key`.",
    bearer: true,
    requireIdempotencyKey: true,
    params: pathId,
    body: retargetLinkDocumentSchema,
    responses: {
      "200": {
        description: "Retargeted link",
        schema: linkExpandedSchema.extend({
          previous_document_id: z.string().nullable(),
          cascaded_child_count: z.number().int(),
          related_dataroom_ids: z.array(z.string()),
        }),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/links/{id}/invitation-campaigns",
    operationId: "listLinkInvitationCampaigns",
    description: "Invitation campaigns for a link.",
    bearer: true,
    params: pathId,
    query: z.object({
      after: z
        .string()
        .optional()
        .describe("History page cursor from a previous response."),
    }),
    responses: {
      "200": {
        description: "Campaigns",
        schema: linkInvitationCampaignsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/links/{id}/collect-visits",
    operationId: "listLinkCollectVisits",
    description: "Collect-form visits for a link.",
    bearer: true,
    params: pathId,
    query: collectVisitsQuerySchema,
    responses: {
      "200": {
        description: "Collect visits",
        schema: collectVisitsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/link-invitation-templates",
    operationId: "listLinkInvitationTemplates",
    description: "Invitation email templates.",
    bearer: true,
    query: z.object({
      content: z
        .boolean()
        .optional()
        .describe("Include the template subject and body."),
    }),
    responses: {
      "200": {
        description: "Templates",
        schema: linkInvitationTemplatesResponseSchema,
      },
    },
  },
  {
    method: "get",
    path: "/link-invitation-templates/{id}",
    operationId: "getLinkInvitationTemplate",
    description: "One invitation template with content.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Template",
        schema: linkInvitationTemplateResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/links/{id}/invitations",
    operationId: "listLinkInvitations",
    description: "Invitation recipients for a link (cursor via `after`).",
    bearer: true,
    params: pathId,
    query: z.object({
      limit: z.coerce.number().int().min(1).optional(),
      after: z
        .string()
        .optional()
        .describe("`<createdAt ISO>|<uuid>` from the previous page."),
    }),
    responses: {
      "200": {
        description: "Recipients",
        schema: linkInvitationListResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/links/{id}/invitation-campaigns/{campaignId}",
    operationId: "getLinkInvitationCampaign",
    description: "One invitation campaign for editing.",
    bearer: true,
    params: z.object({
      id: z.string().min(1),
      campaignId: z.string().min(1),
    }),
    responses: {
      "200": {
        description: "Campaign",
        schema: linkInvitationCampaignResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/links/{id}/detail",
    operationId: "getLinkDetail",
    description: "Rich dashboard link DTO (fat detail shape).",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Link detail",
        schema: linkDetailResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/links/check-slug",
    operationId: "checkLinkSlug",
    description: "Check slug availability on a domain.",
    bearer: true,
    query: z.object({
      linkSlug: z.string().min(1),
      domainSlug: z.string().min(1),
      linkId: z.uuid().optional(),
    }),
    responses: {
      "200": {
        description: "Availability",
        schema: linkSlugAvailabilityResponseSchema,
      },
      "400": { description: "Invalid slug or domain" },
    },
  },
  {
    method: "get",
    path: "/links/views-count",
    operationId: "getLinksViewsCount",
    description: "View counts keyed by link id for a document or dataroom.",
    bearer: true,
    query: z.object({
      documentId: z
        .uuid()
        .optional()
        .describe("Required unless `dataRoomId` is supplied."),
      dataRoomId: z
        .uuid()
        .optional()
        .describe("Required unless `documentId` is supplied."),
    }),
    responses: {
      "200": {
        description: "Counts by link id",
        schema: linkViewsCountResponseSchema,
      },
    },
  },
  {
    method: "get",
    path: "/links/{id}/custom-fields/responses",
    operationId: "listLinkCustomFieldResponses",
    description: "Custom-field responses for a collect link.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Responses",
        schema: linkCustomFieldResponsesResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/links/{id}/custom-fields/responses/{viewId}",
    operationId: "getLinkCustomFieldResponse",
    description: "One view's custom-field response.",
    bearer: true,
    params: z.object({ id: z.string().min(1), viewId: z.string().min(1) }),
    responses: {
      "200": {
        description: "Response",
        schema: linkCustomFieldResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/links/{id}/duplicate",
    operationId: "duplicateLink",
    description:
      "Duplicate a link (the copy fires `link.duplicated` only). Requires `Idempotency-Key`.",
    bearer: true,
    requireIdempotencyKey: true,
    params: pathId,
    responses: {
      "201": {
        description: "Duplicated link",
        schema: dataEnvelope(linkExpandedSchema),
      },
      "404": { description: "Not found" },
    },
  },
];
