import { folderTreePayloadSchema } from "@hvelv/shared/api/schemas/folders";

import { roomMostVisitedQuerySchema } from "@/features/analytics/server/api-v1/room-most-visited";
import { roomOverviewQuerySchema } from "@/features/analytics/server/api-v1/room-overview";
import { roomViewersQuerySchema } from "@/features/analytics/server/api-v1/room-viewers";
import { roomVisitDocsQuerySchema } from "@/features/analytics/server/api-v1/room-visit-docs";
import { roomVisitsQuerySchema } from "@/features/analytics/server/api-v1/room-visits";
import {
  mostVisitedTotalsSchema,
  roomOverviewSchema,
  roomViewerSchema,
  roomVisitDocSchema,
  roomVisitSchema,
  roomVisitsTotalsSchema,
} from "@/features/analytics/server/api-v1/schema";
import { createDataroomBodySchema } from "@/features/datarooms/server/api-v1/create";
import { listQuerySchema as dataroomsListQuerySchema } from "@/features/datarooms/server/api-v1/list";
import { dataroomSchema } from "@/features/datarooms/server/api-v1/schema";
import { updateDataroomBodySchema } from "@/features/datarooms/server/api-v1/update";
import {
  rebalanceSchema,
  patchNodeSchema as roomNodePatchSchema,
} from "@/lib/api/handlers/datarooms/[id]/nodes/roomNodeShared";

import "server-only";

import { z } from "zod";

import {
  addDataroomDocumentsSchema,
  createDataroomFolderSchema,
} from "@hvelv/shared/api/schemas/v1-writes";

import { cursorPageSchema } from "@/lib/api/cursorPage";
import { detailQuerySchema } from "@/lib/api/v1Resource";

import {
  addDataroomDocumentsResponseSchema,
  analyticsPageSchema,
  dataEnvelope,
  dataroomAccessQuerySchema,
  dataroomAccessResponseSchema,
  dataroomAccessUpdateBodySchema,
  dataroomAccessUpdateResponseSchema,
  dataroomDetailResponseSchema,
  dataroomDocumentsQuerySchema,
  dataroomDocumentsResponseSchema,
  dataroomExpandedSchema,
  dataroomLinkPermissionsResponseSchema,
  dataroomNodesTreeQuerySchema,
  dataroomRecentVisitsResponseSchema,
  filterOptionsResponseSchema,
  mostVisitedExpandedSchema,
  offsetPageQueryFields,
  pathId,
  questionAnswersResponseSchema,
  recentVisitsQuerySchema,
  roomBreadcrumbsResponseSchema,
  roomNodeCreatedResponseSchema,
  roomNodeMutationResponseSchema,
  roomNodeRebalanceResponseSchema,
  roomNodeTrashResponseSchema,
  roomQuestionDetailSchema,
  roomQuestionsQuerySchema,
  roomQuestionsResponseSchema,
  roomTasksQuerySchema,
  roomTasksResponseSchema,
  roomVisitDocsPath,
  taskCommentsQuerySchema,
  taskCommentsResponseSchema,
  taskSubtasksQuerySchema,
  taskSubtasksResponseSchema,
  type RouteEntry,
} from "../schemas";

export const dataroomRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/datarooms",
    operationId: "listDatarooms",
    description:
      "List. Dataroom-scoped keys only see allowlisted rooms; link-scoped keys cannot list.",
    bearer: true,
    query: dataroomsListQuerySchema,
    responses: {
      "200": {
        description: "Datarooms",
        schema: cursorPageSchema(dataroomExpandedSchema),
      },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}",
    operationId: "getDataroom",
    description:
      "A single data room. `?expand=owner` embeds the owner member ({id, name, image}); `?fields=` projects top-level keys. Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    query: detailQuerySchema,
    responses: {
      "200": {
        description: "Dataroom",
        schema: dataEnvelope(dataroomExpandedSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/datarooms",
    operationId: "createDataroom",
    description:
      "Create a dataroom. Requires `Idempotency-Key`. Narrowed keys cannot create.",
    bearer: true,
    requireIdempotencyKey: true,
    body: createDataroomBodySchema,
    responses: {
      "201": {
        description: "Created dataroom",
        schema: dataEnvelope(dataroomSchema),
      },
    },
  },
  {
    method: "patch",
    path: "/datarooms/{id}",
    operationId: "updateDataroom",
    description: "Update dataroom settings / archive. Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    body: updateDataroomBodySchema,
    responses: {
      "200": {
        description: "Dataroom",
        schema: dataEnvelope(dataroomSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "delete",
    path: "/datarooms/{id}",
    operationId: "deleteDataroom",
    description:
      "Archive a dataroom (soft delete). Requires `datarooms:manage`. PATCH with `isArchived=false` restores it. Returns 204.",
    bearer: true,
    params: pathId,
    responses: {
      "204": { description: "Archived" },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/analytics/overview",
    operationId: "getDataroomAnalyticsOverview",
    description:
      "Aggregate engagement for a dataroom. Out-of-scope keys → 404. Optional `groupId` narrows to a room group.",
    bearer: true,
    params: pathId,
    query: roomOverviewQuerySchema,
    responses: {
      "200": {
        description: "Overview metrics",
        schema: dataEnvelope(roomOverviewSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/analytics/viewers",
    operationId: "listDataroomAnalyticsViewers",
    description: "Unique viewers for a dataroom. Out-of-scope keys → 404.",
    bearer: true,
    params: pathId,
    query: roomViewersQuerySchema,
    responses: {
      "200": {
        description: "Viewers",
        schema: analyticsPageSchema(roomViewerSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/analytics/most-visited",
    operationId: "listDataroomMostVisited",
    description:
      "Most-visited documents for a dataroom. `?expand=document` embeds slim target documents; `?fields=` projects top-level keys. Includes engagement totals.",
    bearer: true,
    params: pathId,
    query: roomMostVisitedQuerySchema,
    responses: {
      "200": {
        description: "Ranked documents + totals",
        schema: analyticsPageSchema(
          mostVisitedExpandedSchema,
          mostVisitedTotalsSchema,
          true,
        ),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/visits",
    operationId: "listDataroomVisits",
    description: "Recent visits for a dataroom. Includes engagement totals.",
    bearer: true,
    params: pathId,
    query: roomVisitsQuerySchema,
    responses: {
      "200": {
        description: "Visits + totals",
        schema: analyticsPageSchema(roomVisitSchema, roomVisitsTotalsSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/visits/{viewId}/documents",
    operationId: "listDataroomVisitDocuments",
    description:
      "Documents opened within a dataroom visit session. Path `viewId` is the room session; each row's `viewId` is the per-document view. Unknown session `viewId` → 404. Out-of-scope / link-scoped keys → 404. Optional `start`/`end` are ISO-8601 (omit both for all-time).",
    bearer: true,
    params: roomVisitDocsPath,
    query: roomVisitDocsQuerySchema,
    responses: {
      "200": {
        description: "Visit documents",
        schema: analyticsPageSchema(roomVisitDocSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/access",
    operationId: "getDataroomAccess",
    description: "Member access/exclusion list for a dataroom.",
    bearer: true,
    params: pathId,
    query: dataroomAccessQuerySchema,
    responses: {
      "200": {
        description: "Access list",
        schema: dataroomAccessResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/datarooms/{id}/access",
    operationId: "updateDataroomAccess",
    description:
      "Exclude or restore a member's access to a dataroom. Requires `Idempotency-Key`.",
    bearer: true,
    params: pathId,
    body: dataroomAccessUpdateBodySchema,
    requireIdempotencyKey: true,
    responses: {
      "200": {
        description: "Updated",
        schema: dataroomAccessUpdateResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/documents",
    operationId: "listDataroomDocuments",
    description: "Content list for a dataroom (dashboard DTO shape).",
    bearer: true,
    params: pathId,
    query: dataroomDocumentsQuerySchema,
    responses: {
      "200": {
        description: "Documents",
        schema: dataroomDocumentsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/nodes/tree",
    operationId: "getDataroomNodesTree",
    description:
      "Room folder tree: root at no parent, children with `?parentId=`, flat list with `?all=1`.",
    bearer: true,
    params: pathId,
    query: dataroomNodesTreeQuerySchema,
    responses: {
      "200": {
        description: "Tree",
        schema: folderTreePayloadSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/questions",
    operationId: "listDataroomQuestions",
    description: "Q&A questions for a dataroom (dashboard DTO shape).",
    bearer: true,
    params: pathId,
    query: roomQuestionsQuerySchema,
    responses: {
      "200": {
        description: "Questions",
        schema: roomQuestionsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/questions/{questionId}",
    operationId: "getDataroomQuestion",
    description: "Single Q&A question.",
    bearer: true,
    params: z.object({ id: z.string().min(1), questionId: z.string().min(1) }),
    responses: {
      "200": {
        description: "Question",
        schema: dataEnvelope(roomQuestionDetailSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/questions/{questionId}/answers",
    operationId: "listQuestionAnswers",
    description: "Answers for a Q&A question.",
    bearer: true,
    params: z.object({ id: z.string().min(1), questionId: z.string().min(1) }),
    query: z.object({ ...offsetPageQueryFields }),
    responses: {
      "200": {
        description: "Answers",
        schema: questionAnswersResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/tasks",
    operationId: "listDataroomTasks",
    description:
      "Board sections and items for a dataroom (dashboard DTO shape).",
    bearer: true,
    params: pathId,
    query: roomTasksQuerySchema,
    responses: {
      "200": {
        description: "Tasks board",
        schema: roomTasksResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/tasks/comments",
    operationId: "listDataroomTaskComments",
    description: "Board item comments for a dataroom.",
    bearer: true,
    params: pathId,
    query: taskCommentsQuerySchema,
    responses: {
      "200": {
        description: "Comments",
        schema: taskCommentsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/tasks/subtasks",
    operationId: "listDataroomSubtasks",
    description: "Board subtasks for a dataroom.",
    bearer: true,
    params: pathId,
    query: taskSubtasksQuerySchema,
    responses: {
      "200": {
        description: "Subtasks",
        schema: taskSubtasksResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/nodes/breadcrumb",
    operationId: "getRoomBreadcrumbs",
    description: "getRoomBreadcrumbs.",
    bearer: true,
    params: pathId,
    query: z.object({
      folderId: z.string().optional(),
      activeFilter: z.enum(["organization", "deleted"]).optional(),
    }),
    responses: {
      "200": {
        description: "Breadcrumbs",
        schema: roomBreadcrumbsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/documents/count",
    operationId: "getRoomDocumentCount",
    description: "getRoomDocumentCount.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Placed document count",
        schema: dataEnvelope(z.object({ count: z.number() })),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/links/{linkId}/permissions",
    operationId: "getDataroomLinkPermissions",
    description: "getDataroomLinkPermissions.",
    bearer: true,
    params: z.object({ id: z.string().min(1), linkId: z.string().min(1) }),
    responses: {
      "200": {
        description: "Permission grid for the link",
        schema: dataroomLinkPermissionsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/datarooms/{id}/documents",
    operationId: "addDataroomDocuments",
    description:
      "Add library documents to a dataroom. Requires `Idempotency-Key`.",
    bearer: true,
    requireIdempotencyKey: true,
    params: pathId,
    body: addDataroomDocumentsSchema,
    responses: {
      "200": {
        description: "Already present",
        schema: addDataroomDocumentsResponseSchema,
      },
      "201": {
        description: "Added",
        schema: addDataroomDocumentsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },

  {
    method: "get",
    path: "/datarooms/{id}/analytics/recent-visits",
    operationId: "listDataroomRecentVisits",
    description: "listDataroomRecentVisits.",
    bearer: true,
    params: pathId,
    query: recentVisitsQuerySchema,
    responses: {
      "200": {
        description: "Recent visits",
        schema: dataroomRecentVisitsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/analytics/viewers/targets",
    operationId: "listDataroomViewerTargets",
    description: "listDataroomViewerTargets.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Viewer target options",
        schema: filterOptionsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/datarooms/{id}/analytics/recent-visits/viewers",
    operationId: "listDataroomRecentVisitViewers",
    description: "Viewer filter options for recent visits.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Viewer options",
        schema: filterOptionsResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },

  {
    method: "get",
    path: "/datarooms/{id}/detail",
    operationId: "getDataroomDetail",
    description: "Rich dashboard dataroom DTO (fat detail shape).",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Dataroom detail",
        schema: dataroomDetailResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },

  {
    method: "post",
    path: "/datarooms/{id}/nodes",
    operationId: "createRoomNode",
    description: "createRoomNode.",
    bearer: true,
    requireIdempotencyKey: true,
    params: pathId,
    body: createDataroomFolderSchema,
    responses: {
      "201": {
        description: "Created node",
        schema: roomNodeCreatedResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "patch",
    path: "/datarooms/{id}/nodes/{nodeId}",
    operationId: "updateRoomNode",
    description: "updateRoomNode.",
    bearer: true,
    requireIdempotencyKey: true,
    params: z.object({ id: z.string().min(1), nodeId: z.string().min(1) }),
    body: roomNodePatchSchema,
    responses: {
      "200": {
        description: "Updated node",
        schema: roomNodeMutationResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "delete",
    path: "/datarooms/{id}/nodes/{nodeId}",
    operationId: "trashRoomNode",
    description: "trashRoomNode.",
    bearer: true,
    params: z.object({ id: z.string().min(1), nodeId: z.string().min(1) }),
    requireIdempotencyKey: true,
    responses: {
      "200": {
        description: "Trashed node",
        schema: roomNodeTrashResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/datarooms/{id}/nodes/{nodeId}/restore",
    operationId: "restoreRoomNode",
    description: "restoreRoomNode.",
    bearer: true,
    requireIdempotencyKey: true,
    params: z.object({ id: z.string().min(1), nodeId: z.string().min(1) }),
    responses: {
      "200": {
        description: "Restored node",
        schema: roomNodeMutationResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/datarooms/{id}/nodes/rebalance",
    operationId: "rebalanceRoomNodes",
    description: "rebalanceRoomNodes.",
    bearer: true,
    requireIdempotencyKey: true,
    params: pathId,
    body: rebalanceSchema,
    responses: {
      "200": {
        description: "Rebalanced",
        schema: roomNodeRebalanceResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
];
