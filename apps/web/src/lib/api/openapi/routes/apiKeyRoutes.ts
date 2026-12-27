import { listKeysQuerySchema } from "@/features/auth/server/api-key/management";
import {
  createApiKeySchema,
  updateApiKeySchema,
} from "@/features/auth/shared/api-key/schemas";

import "server-only";

import { z } from "zod";

import { sourceMessageText, type MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { cursorPageSchema } from "@/lib/api/cursorPage";

import {
  apiKeySchema,
  dataEnvelope,
  FORWARD_ONLY_PAGE_DESCRIPTION,
  pathId,
  type RouteEntry,
} from "../schemas";

/** OpenAPI routes are module-level constants; docs never parse with these. */
const sourceTranslator: MsgTr = sourceMessageText;

export const apiKeyRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/api-keys",
    operationId: "listApiKeys",
    description:
      "Session only; requires the `developers:api_keys` permission. Secrets are never returned.",
    bearer: false,
    query: listKeysQuerySchema,
    responses: {
      "200": {
        description: "API keys",
        schema: cursorPageSchema(apiKeySchema).describe(
          FORWARD_ONLY_PAGE_DESCRIPTION,
        ),
      },
    },
  },
  {
    method: "post",
    path: "/api-keys",
    operationId: "createApiKey",
    description:
      "Session only; requires the `developers:api_keys` permission. Returns `secret` once — store it, it is never shown again. Requires `Idempotency-Key`.",
    bearer: false,
    requireIdempotencyKey: true,
    body: createApiKeySchema(sourceTranslator),
    responses: {
      "201": {
        description: "API key with one-time secret",
        schema: dataEnvelope(apiKeySchema.extend({ secret: z.string() })),
      },
    },
  },
  {
    method: "get",
    path: "/api-keys/{id}",
    operationId: "getApiKey",
    description: "Session only; requires the `developers:api_keys` permission.",
    bearer: false,
    params: pathId,
    responses: {
      "200": {
        description: "API key",
        schema: dataEnvelope(apiKeySchema),
      },
      "404": { description: "API key not found" },
    },
  },
  {
    method: "patch",
    path: "/api-keys/{id}",
    operationId: "updateApiKey",
    description: "Session only; requires the `developers:api_keys` permission.",
    bearer: false,
    params: pathId,
    body: updateApiKeySchema(sourceTranslator),
    responses: {
      "200": {
        description: "API key",
        schema: dataEnvelope(apiKeySchema),
      },
      "404": { description: "API key not found" },
    },
  },
  {
    method: "delete",
    path: "/api-keys/{id}",
    operationId: "revokeApiKey",
    description:
      "Session only; requires the `developers:api_keys` permission. Revocation is immediate. Returns 204.",
    bearer: false,
    params: pathId,
    responses: {
      "204": { description: "Revoked" },
      "404": { description: "API key not found" },
    },
  },
];
