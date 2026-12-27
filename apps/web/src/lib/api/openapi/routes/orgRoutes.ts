import "server-only";

import { z } from "zod";

import { tagDeletedSchema } from "@hvelv/shared/api/schemas/tags";
import { updateOrganizationSchema } from "@hvelv/shared/api/schemas/v1-writes";

import {
  dataEnvelope,
  invitationsListResponseSchema,
  invitationsQuerySchema,
  inviteMemberBodySchema,
  inviteMemberResponseSchema,
  memberOptionsQuerySchema,
  memberOptionsResponseSchema,
  memberOwnedContentResponseSchema,
  membersListResponseSchema,
  orgCurrentSchema,
  orgMembersListQuerySchema,
  patchOrgResultSchema,
  pathId,
  transferMemberContentBodySchema,
  transferMemberContentResponseSchema,
  updateInvitationRoleBodySchema,
  updateInvitationRoleResponseSchema,
  updateMemberRoleBodySchema,
  updateMemberRoleResponseSchema,
  type RouteEntry,
} from "../schemas";

export const orgRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/organizations/current",
    operationId: "getCurrentOrganization",
    description: "Organization bound to the calling key.",
    bearer: true,
    responses: {
      "200": {
        description: "Current organization",
        schema: dataEnvelope(orgCurrentSchema),
      },
    },
  },
  {
    method: "patch",
    path: "/organizations/current",
    operationId: "updateCurrentOrganization",
    description:
      "Update organization settings (`name, slug, logo, description, brandUrl, socialLinks, timezone`). Requires the Admin or Owner role. Unknown fields are rejected.",
    bearer: true,
    body: updateOrganizationSchema,
    responses: {
      "200": {
        description: "Updated organization",
        schema: dataEnvelope(patchOrgResultSchema),
      },
      "403": { description: "Missing permission for one or more fields" },
      "409": { description: "Name or slug already in use" },
    },
  },
  {
    method: "get",
    path: "/members",
    operationId: "listMembers",
    description: "Members of the organization bound to the calling key.",
    bearer: true,
    query: orgMembersListQuerySchema,
    responses: {
      "200": {
        description: "OK",
        schema: membersListResponseSchema,
      },
    },
  },
  {
    method: "get",
    path: "/members/options",
    operationId: "listMemberOptions",
    description: "Lightweight member picker options.",
    bearer: true,
    query: memberOptionsQuerySchema,
    responses: {
      "200": {
        description: "Member options",
        schema: memberOptionsResponseSchema,
      },
    },
  },
  {
    method: "post",
    path: "/members",
    operationId: "inviteMember",
    description: "Invite a member by email. Requires `Idempotency-Key`.",
    bearer: true,
    body: inviteMemberBodySchema,
    requireIdempotencyKey: true,
    responses: {
      "201": {
        description: "OK",
        schema: inviteMemberResponseSchema,
      },
    },
  },
  {
    method: "patch",
    path: "/members/{id}",
    operationId: "updateMemberRole",
    description: "Assign a new role to a member.",
    bearer: true,
    params: pathId,
    body: updateMemberRoleBodySchema,
    responses: {
      "200": {
        description: "OK",
        schema: updateMemberRoleResponseSchema,
      },
    },
  },
  {
    method: "delete",
    path: "/members/{id}",
    operationId: "removeMember",
    description: "Remove a member (owned content is reassigned to the owner).",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "OK",
        schema: dataEnvelope(tagDeletedSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/members/{id}/content",
    operationId: "getMemberOwnedContent",
    description: "Content owned by a member (transfer preview).",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "OK",
        schema: memberOwnedContentResponseSchema,
      },
    },
  },
  {
    method: "post",
    path: "/members/{id}/content",
    operationId: "transferMemberContent",
    description:
      "Transfer a member's owned content to the owner. Requires `Idempotency-Key`.",
    bearer: true,
    params: pathId,
    body: transferMemberContentBodySchema,
    requireIdempotencyKey: true,
    responses: {
      "200": {
        description: "OK",
        schema: transferMemberContentResponseSchema,
      },
    },
  },
  {
    method: "get",
    path: "/invitations",
    operationId: "listInvitations",
    description: "Pending invitations. Requires `members:invite`.",
    bearer: true,
    query: invitationsQuerySchema,
    responses: {
      "200": {
        description: "OK",
        schema: invitationsListResponseSchema,
      },
    },
  },
  {
    method: "post",
    path: "/invitations/{id}/role",
    operationId: "updateInvitationRole",
    description:
      "Change a pending invitation's role. Requires `Idempotency-Key`.",
    bearer: true,
    params: pathId,
    body: updateInvitationRoleBodySchema,
    requireIdempotencyKey: true,
    responses: {
      "200": {
        description: "OK",
        schema: updateInvitationRoleResponseSchema,
      },
    },
  },
  {
    method: "post",
    path: "/invitations/{id}/cancel",
    operationId: "cancelInvitation",
    description: "Cancel a pending invitation. Requires `Idempotency-Key`.",
    bearer: true,
    params: pathId,
    requireIdempotencyKey: true,
    responses: {
      "200": {
        description: "OK",
        schema: dataEnvelope(z.object({ success: z.literal(true) })),
      },
    },
  },
];
