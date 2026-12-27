import "server-only";

import { and, eq, sql } from "@hvelv/db";
import { WebhookDelivery, WebhookEndpoint } from "@hvelv/db/schema";

import { type ApiActor } from "@/features/auth/server";

/** Shared by every read and `returning`, so shapes cannot drift. */
export const endpointColumns = {
  id: WebhookEndpoint.id,
  targetUrl: WebhookEndpoint.targetUrl,
  description: WebhookEndpoint.description,
  operations: WebhookEndpoint.operations,
  hasSecret: sql<boolean>`(${WebhookEndpoint.secret} is not null and ${WebhookEndpoint.secret} <> '')`,
  secretRotatedAt: WebhookEndpoint.secretRotatedAt,
  consecutiveFailures: WebhookEndpoint.consecutiveFailures,
  failingSince: WebhookEndpoint.failingSince,
  disabledAt: WebhookEndpoint.disabledAt,
  disabledReason: WebhookEndpoint.disabledReason,
  apiVersion: WebhookEndpoint.apiVersion,
  customHeaders: WebhookEndpoint.customHeaders,
  createdAt: WebhookEndpoint.createdAt,
  updatedAt: WebhookEndpoint.updatedAt,
} as const;

export const deliveryColumns = {
  id: WebhookDelivery.id,
  deliveryId: WebhookDelivery.deliveryId,
  eventId: WebhookDelivery.eventId,
  eventName: WebhookDelivery.eventName,
  status: WebhookDelivery.status,
  lastHttpStatus: WebhookDelivery.lastHttpStatus,
  lastError: WebhookDelivery.lastError,
  requestBodyPreview: WebhookDelivery.requestBodyPreview,
  responsePreview: WebhookDelivery.responsePreview,
  requestBodySha256: WebhookDelivery.requestBodySha256,
  responseBodySha256: WebhookDelivery.responseBodySha256,
  targetUrl: WebhookDelivery.targetUrl,
  createdAt: WebhookDelivery.createdAt,
} as const;

export const ownedBy = (actor: ApiActor, id: string) =>
  and(
    eq(WebhookEndpoint.id, id),
    eq(WebhookEndpoint.organizationId, actor.organizationId),
  );

/** Clears an auto-disable together with the failure streak that caused it. */
export const HEALTH_RESET = {
  consecutiveFailures: 0,
  failingSince: null,
  disabledAt: null,
  disabledReason: null,
} as const;

export const MAX_CLEAR_IDS = 100;

export const TEST_SENDS_PER_HOUR = 10;
