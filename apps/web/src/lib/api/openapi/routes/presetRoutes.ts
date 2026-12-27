import "server-only";

import {
  linkPresetDeletedSchema,
  linkPresetDetailSchema,
  linkPresetListPayloadSchema,
  linkPresetSummarySchema,
} from "@hvelv/shared/api/schemas/link-presets";
import {
  createLinkPresetSchema as createLinkPresetBodySchema,
  updateLinkPresetSchema as updateLinkPresetBodySchema,
} from "@hvelv/shared/api/schemas/v1-writes";

import { dataEnvelope, pathId, type RouteEntry } from "../schemas";

export const presetRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/link-presets",
    operationId: "listLinkPresets",
    description: "Link presets (dashboard DTO shape).",
    bearer: true,
    conditional: true,
    responses: {
      "200": {
        description: "Link presets",
        schema: dataEnvelope(linkPresetListPayloadSchema),
      },
    },
  },
  {
    method: "post",
    path: "/link-presets",
    operationId: "createLinkPreset",
    description: "Create a link preset. Requires `Idempotency-Key`.",
    bearer: true,
    body: createLinkPresetBodySchema,
    requireIdempotencyKey: true,
    responses: {
      "201": {
        description: "Created preset",
        schema: dataEnvelope(linkPresetSummarySchema),
      },
    },
  },
  {
    method: "get",
    path: "/link-presets/{id}",
    operationId: "getLinkPreset",
    description: "Link preset details.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Link preset",
        schema: dataEnvelope(linkPresetDetailSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "patch",
    path: "/link-presets/{id}",
    operationId: "updateLinkPreset",
    description: "Update a link preset.",
    bearer: true,
    params: pathId,
    body: updateLinkPresetBodySchema,
    responses: {
      "200": {
        description: "Link preset",
        schema: dataEnvelope(linkPresetSummarySchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "delete",
    path: "/link-presets/{id}",
    operationId: "deleteLinkPreset",
    description: "Delete a link preset.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Deleted",
        schema: dataEnvelope(linkPresetDeletedSchema),
      },
      "404": { description: "Not found" },
    },
  },
];
