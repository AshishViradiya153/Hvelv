import {
  addGroupMemberBodySchema,
  createGroupBodySchema,
  groupDetailSchema,
  groupMemberPathSchema,
  groupMemberSchema,
  groupMembersQuerySchema,
  groupPermissionsPayloadSchema,
  groupPermissionsUpdatePayloadSchema,
  groupSchema,
  groupsDeleteQuerySchema,
  groupsListQuerySchema,
  updateGroupBodySchema,
  updateGroupPermissionsBodySchema,
} from "@hvelv/shared/api/schemas/groups";

import "server-only";

import { cursorPageSchema } from "@/lib/api/cursorPage";

import {
  dataEnvelope,
  FORWARD_ONLY_PAGE_DESCRIPTION,
  pathId,
  type RouteEntry,
} from "../schemas";

export const groupRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/groups",
    operationId: "listGroups",
    description:
      "Newest first; page with `limit` + `cursor`. Dataroom-scoped keys must pass `?dataroomId=`; link-scoped keys cannot list.",
    bearer: true,
    query: groupsListQuerySchema,
    responses: {
      "200": {
        description: "Groups",
        schema: cursorPageSchema(groupSchema).describe(
          FORWARD_ONLY_PAGE_DESCRIPTION,
        ),
      },
    },
  },
  {
    method: "post",
    path: "/groups",
    operationId: "createGroup",
    description:
      "Create a group. Requires `Idempotency-Key` and the `contacts:groups` permission. Narrowed keys may only create into allowed rooms.",
    bearer: true,
    body: createGroupBodySchema,
    requireIdempotencyKey: true,
    responses: {
      "201": {
        description: "Created group",
        schema: dataEnvelope(groupSchema),
      },
    },
  },
  {
    method: "get",
    path: "/groups/{id}",
    operationId: "getGroup",
    description: "A single group. Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    responses: {
      "200": { description: "Group", schema: dataEnvelope(groupSchema) },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/groups/{id}/detail",
    operationId: "getGroupDetail",
    description:
      "Fat group repr for the dashboard (counts, tagIds, allow-list fields). Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Group detail",
        schema: dataEnvelope(groupDetailSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "patch",
    path: "/groups/{id}",
    operationId: "updateGroup",
    description:
      "Rename or toggle group visibility. Set `isArchived` to archive or restore a group; it cannot be combined with other fields. Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    body: updateGroupBodySchema,
    responses: {
      "200": { description: "Group", schema: dataEnvelope(groupSchema) },
      "404": { description: "Not found" },
    },
  },
  {
    method: "delete",
    path: "/groups/{id}",
    operationId: "deleteGroup",
    description:
      "Archive a group (default) or permanently delete an archived group and every link assigned to it with `?permanent=true`. Requires the `contacts:groups` permission. Returns 204.",
    bearer: true,
    params: pathId,
    query: groupsDeleteQuerySchema,
    responses: {
      "204": { description: "Archived or permanently deleted" },
      "404": { description: "Not found" },
      "409": { description: "Group must be archived before permanent delete" },
    },
  },
  {
    method: "get",
    path: "/groups/{id}/members",
    operationId: "listGroupMembers",
    description:
      "Group members, most recently added first. Out-of-scope → 404.",
    bearer: true,
    query: groupMembersQuerySchema,
    params: pathId,
    responses: {
      "200": {
        description: "Group members",
        schema: cursorPageSchema(groupMemberSchema).describe(
          FORWARD_ONLY_PAGE_DESCRIPTION,
        ),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/groups/{id}/members",
    operationId: "addGroupMember",
    description:
      "Add a viewer to a group. Requires `Idempotency-Key`. Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    body: addGroupMemberBodySchema,
    requireIdempotencyKey: true,
    responses: {
      "201": {
        description: "Added member",
        schema: dataEnvelope(groupMemberSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "delete",
    path: "/groups/{id}/members/{viewerId}",
    operationId: "removeGroupMember",
    description: "Remove a viewer from a group. Returns 204.",
    bearer: true,
    params: groupMemberPathSchema,
    responses: {
      "204": { description: "Removed" },
      "404": { description: "Membership not found" },
    },
  },
  {
    method: "patch",
    path: "/groups/{id}/permissions",
    operationId: "updateGroupPermissions",
    description:
      "Replace per-folder/document permissions for a group. Requires `contacts:groups` and the `links:permissions` permission. Returns the count of changed permissions.",
    bearer: true,
    params: pathId,
    body: updateGroupPermissionsBodySchema,
    responses: {
      "200": {
        description: "Updated",
        schema: dataEnvelope(groupPermissionsUpdatePayloadSchema),
      },
      "403": { description: "Missing sharing permission" },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/groups/{id}/permissions",
    operationId: "getGroupPermissions",
    description:
      "Per-folder/document permission grid for a group. Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Group permissions",
        schema: dataEnvelope(groupPermissionsPayloadSchema),
      },
      "404": { description: "Not found" },
    },
  },
];
