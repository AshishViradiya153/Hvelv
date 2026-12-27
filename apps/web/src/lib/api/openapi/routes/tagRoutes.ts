import "server-only";

import {
  tagDeletedSchema,
  tagSchema,
  tagsListPayloadSchema,
} from "@hvelv/shared/api/schemas/tags";
import {
  createTagSchema,
  updateTagSchema,
} from "@hvelv/shared/api/schemas/v1-writes";

import { dataEnvelope, pathId, type RouteEntry } from "../schemas";

export const tagRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/tags",
    operationId: "listTags",
    description: "Organization tags (dashboard DTO shape).",
    bearer: true,
    conditional: true,
    responses: {
      "200": {
        description: "Tags",
        schema: dataEnvelope(tagsListPayloadSchema),
      },
    },
  },
  {
    method: "post",
    path: "/tags",
    operationId: "createTag",
    description: "Create a tag. Requires `Idempotency-Key`.",
    bearer: true,
    body: createTagSchema,
    requireIdempotencyKey: true,
    responses: {
      "201": {
        description: "Created tag",
        schema: dataEnvelope(tagSchema),
      },
    },
  },
  {
    method: "get",
    path: "/tags/{id}",
    operationId: "getTag",
    description: "Tag details.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Tag",
        schema: dataEnvelope(tagSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "patch",
    path: "/tags/{id}",
    operationId: "updateTag",
    description: "Update a tag.",
    bearer: true,
    params: pathId,
    body: updateTagSchema,
    responses: {
      "200": {
        description: "Tag",
        schema: dataEnvelope(tagSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "delete",
    path: "/tags/{id}",
    operationId: "deleteTag",
    description: "Delete a tag.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Deleted tag",
        schema: dataEnvelope(tagDeletedSchema),
      },
      "404": { description: "Not found" },
    },
  },
];
