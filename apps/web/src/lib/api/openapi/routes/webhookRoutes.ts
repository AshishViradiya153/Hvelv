import {
  deliveriesQuerySchema as deliveryQuerySchema,
  webhookDeliveriesPageSchema,
  webhookDeliveryDetailSchema,
  webhookEventCatalogSchema,
  webhookSchema,
  webhooksQuerySchema,
} from "@/features/organization/server/api-v1/webhooks";

import "server-only";

import { z } from "zod";

import { WEBHOOK_EVENT_NAMES } from "@hvelv/shared/webhooks/events";

import { cursorPageSchema } from "@/lib/api/cursorPage";

import {
  dataEnvelope,
  deadLetterSchema,
  deliveryRetryPath,
  FORWARD_ONLY_PAGE_DESCRIPTION,
  pathId,
  type RouteEntry,
} from "../schemas";

export const webhookRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/webhooks",
    operationId: "listWebhooks",
    description: "Webhook endpoints, newest first. Requires the admin role.",
    bearer: true,
    query: webhooksQuerySchema,
    responses: {
      "200": {
        description: "Webhooks",
        schema: cursorPageSchema(webhookSchema).describe(
          FORWARD_ONLY_PAGE_DESCRIPTION,
        ),
      },
    },
  },
  {
    method: "get",
    path: "/webhooks/events",
    operationId: "listWebhookEvents",
    description: `Catalog of concrete webhook events (${WEBHOOK_EVENT_NAMES.length}) by object, signing scheme, and payload \`apiVersion\`. Use this to validate \`operations\` patterns offline; patterns are \`object.action\`, \`object.*\`, \`*.action\`, or \`*.*\`.`,
    bearer: true,
    responses: {
      "200": {
        description: "Webhook event catalog",
        schema: dataEnvelope(webhookEventCatalogSchema),
      },
    },
  },
  {
    method: "get",
    path: "/webhooks/{id}",
    operationId: "getWebhook",
    description: "Webhook endpoint details. Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Webhook",
        schema: dataEnvelope(webhookSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/webhooks/{id}/deliveries",
    operationId: "listWebhookDeliveries",
    description: "Delivery history for an endpoint, newest first.",
    bearer: true,
    query: deliveryQuerySchema,
    params: pathId,
    responses: {
      "200": {
        description: "Deliveries page",
        schema: webhookDeliveriesPageSchema,
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/webhooks/{id}/deliveries/{deliveryId}",
    operationId: "getWebhookDelivery",
    description:
      "Single delivery detail: status, HTTP status, error, body previews (≤2000 chars), content hashes, and target URL.",
    bearer: true,
    params: deliveryRetryPath,
    responses: {
      "200": {
        description: "Delivery detail",
        schema: dataEnvelope(webhookDeliveryDetailSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/webhooks/dead-letters",
    operationId: "listDeadLetters",
    description:
      "Outbox rows that exhausted relay attempts, newest first (max 100).",
    bearer: true,
    query: z.object({
      limit: z.coerce.number().int().min(1).max(100).optional(),
    }),
    responses: {
      "200": {
        description: "Dead letters",
        schema: dataEnvelope(z.array(deadLetterSchema)),
      },
    },
  },
];
