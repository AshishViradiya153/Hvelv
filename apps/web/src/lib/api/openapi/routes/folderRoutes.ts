import {
  createFolderBodySchema,
  folderSchema,
  foldersListQuerySchema,
  folderTreePayloadSchema,
  folderTreeQuerySchema,
  nodeBreadcrumbsPayloadSchema,
  nodeBreadcrumbsQuerySchema,
  nodeCountPayloadSchema,
  nodeMutationPayloadSchema,
  nodeTrashPayloadSchema,
  spaceQuerySchema,
  updateFolderBodySchema,
  updateNodeBodySchema,
} from "@hvelv/shared/api/schemas/folders";
import { createFolderSchema } from "@hvelv/shared/api/schemas/v1-writes";

import "server-only";

import { cursorPageSchema } from "@/lib/api/cursorPage";
import { detailQuerySchema } from "@/lib/api/v1Resource";

import { dataEnvelope, pathId, type RouteEntry } from "../schemas";

export const folderRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/folders",
    operationId: "listFolders",
    description:
      "Library folders by default; pass `?dataroomId=` for room folders. Dataroom-scoped keys must pass `?dataroomId=`.",
    bearer: true,
    query: foldersListQuerySchema,
    responses: {
      "200": {
        description: "Folders",
        schema: cursorPageSchema(folderSchema),
      },
    },
  },
  {
    method: "get",
    path: "/folders/{id}",
    operationId: "getFolder",
    description:
      "Single folder. `?fields=` projects top-level keys. Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    query: detailQuerySchema,
    responses: {
      "200": { description: "Folder", schema: dataEnvelope(folderSchema) },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/folders",
    operationId: "createFolder",
    description:
      "Create a library folder, or a room folder when `dataroomId` is set. Requires `Idempotency-Key`.",
    bearer: true,
    requireIdempotencyKey: true,
    body: createFolderBodySchema,
    responses: {
      "201": {
        description: "Created folder",
        schema: dataEnvelope(folderSchema),
      },
    },
  },
  {
    method: "patch",
    path: "/folders/{id}",
    operationId: "updateFolder",
    description:
      "Rename and/or move a library folder. Dataroom folders must use room node APIs. `Idempotency-Key` is optional (dedupe when sent). Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    body: updateFolderBodySchema,
    responses: {
      "200": { description: "Folder", schema: dataEnvelope(folderSchema) },
      "404": { description: "Not found" },
    },
  },
  {
    method: "delete",
    path: "/folders/{id}",
    operationId: "deleteFolder",
    description:
      "Soft-trash a library folder and its subtree. `Idempotency-Key` is optional; same-key retries replay 204. Returns 204.",
    bearer: true,
    params: pathId,
    responses: {
      "204": { description: "Deleted" },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/folders/{id}/restore",
    operationId: "restoreFolder",
    description:
      "Restore a trashed library folder. Requires `Idempotency-Key`. Out-of-scope → 404.",
    bearer: true,
    requireIdempotencyKey: true,
    params: pathId,
    responses: {
      "200": { description: "Folder", schema: dataEnvelope(folderSchema) },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/folders/tree",
    operationId: "getFolderTree",
    description:
      "Folder tree: root at no parent, children with `?parentId=`, flat list with `?all=1`. `?space=personal` scopes to the caller.",
    bearer: true,
    query: folderTreeQuerySchema,
    responses: {
      "200": {
        description: "Tree",
        schema: dataEnvelope(folderTreePayloadSchema),
      },
    },
  },
  {
    method: "get",
    path: "/nodes/breadcrumb",
    operationId: "getNodeBreadcrumbs",
    description: "Folder breadcrumb chain (library or personal space).",
    bearer: true,
    query: nodeBreadcrumbsQuerySchema,
    responses: {
      "200": {
        description: "Breadcrumbs",
        schema: dataEnvelope(nodeBreadcrumbsPayloadSchema),
      },
    },
  },
  {
    method: "get",
    path: "/nodes/count",
    operationId: "getNodeCount",
    description: "Organization folder count (plan pool).",
    bearer: true,
    responses: {
      "200": {
        description: "Count",
        schema: dataEnvelope(nodeCountPayloadSchema),
      },
    },
  },

  {
    method: "post",
    path: "/nodes",
    operationId: "createNode",
    description: "createNode.",
    bearer: true,
    requireIdempotencyKey: true,
    query: spaceQuerySchema,
    body: createFolderSchema,
    responses: {
      "201": {
        description: "Created node",
        schema: dataEnvelope(nodeMutationPayloadSchema),
      },
    },
  },
  {
    method: "patch",
    path: "/nodes/{id}",
    operationId: "updateNode",
    description: "updateNode.",
    bearer: true,
    params: pathId,
    query: spaceQuerySchema,
    body: updateNodeBodySchema,
    requireIdempotencyKey: true,
    responses: {
      "200": {
        description: "Updated node",
        schema: dataEnvelope(nodeMutationPayloadSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "delete",
    path: "/nodes/{id}",
    operationId: "trashNode",
    description: "trashNode.",
    bearer: true,
    params: pathId,
    query: spaceQuerySchema,
    requireIdempotencyKey: true,
    responses: {
      "200": {
        description: "Trashed node",
        schema: dataEnvelope(nodeTrashPayloadSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/nodes/{id}/restore",
    operationId: "restoreNode",
    description: "restoreNode.",
    bearer: true,
    requireIdempotencyKey: true,
    params: pathId,
    query: spaceQuerySchema,
    responses: {
      "200": {
        description: "Restored node",
        schema: dataEnvelope(nodeMutationPayloadSchema),
      },
      "404": { description: "Not found" },
    },
  },
];
