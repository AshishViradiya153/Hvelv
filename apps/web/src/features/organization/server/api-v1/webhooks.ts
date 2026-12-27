import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { HVELV_API_VERSION } from "@hvelv/shared/application";
import {
  WEBHOOK_EVENT_CATALOG,
  WEBHOOK_EVENT_NAMES,
} from "@hvelv/shared/webhooks/events";
import { WEBHOOK_DELIVERY_STATUSES } from "@hvelv/shared/webhooks/status";
import {
  isValidWebhookSecret,
  WEBHOOK_HEADERS,
  WEBHOOK_TOLERANCE_SECONDS,
} from "@hvelv/shared/webhooks/verify";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import * as webhookService from "@/features/organization/server/webhooks/webhooks.service";
import {
  cursorPage,
  cursorPageInfo,
  cursorPageSchema,
  cursorQuerySchema,
  decodeCursor,
  encodeCursor,
  resolveForwardCursorInput,
} from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import {
  ifMatchVersion,
  readRowVersion,
  VERSIONED,
  withRowVersion,
} from "@/lib/api/rowVersion";
import { readJsonBody } from "@/lib/api/utils";
import { stripLocatorParams } from "@/lib/api/v1Resource";
import { parseIdListParam } from "@/lib/validation/webhookValidations";
import type { Delivery } from "@/lib/webhooks/delivery";

const webhookSecretSchema = z.string().refine(isValidWebhookSecret, {
  error: "Secret must be whsec_ followed by 24-64 base64-encoded bytes",
});

export const webhookSchema = z.object({
  id: z.string(),
  targetUrl: z.string(),
  description: z.string().nullable(),
  operations: z.array(z.string()),
  hasSecret: z.boolean(),
  secretRotatedAt: z.string().nullable(),
  consecutiveFailures: z.number().int(),
  failingSince: z
    .string()
    .nullable()
    .describe(
      "Start of the current unbroken failure streak. Endpoints failing for 5 days are disabled.",
    ),
  disabledAt: z.string().nullable(),
  disabledReason: z.string().nullable(),
  apiVersion: z.string(),
  customHeaderNames: z
    .array(z.string())
    .describe("Configured custom header names. Values are write-only."),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const createWebhookBodySchema = z
  .object({
    targetUrl: z.url().describe("HTTPS endpoint receiving event POSTs."),
    description: z
      .string()
      .max(500)
      .optional()
      .describe("Human note about this endpoint."),
    secret: webhookSecretSchema
      .optional()
      .describe(
        "Standard Webhooks signing secret (whsec_ + base64). One is generated when omitted.",
      ),
    operations: z
      .array(z.string().min(1).max(200))
      .min(1)
      .describe("Event patterns like link.created, link.*, *.*."),
    apiVersion: z
      .string()
      .max(20)
      .optional()
      .describe(
        "Payload version pin for this endpoint. Defaults to the current version.",
      ),
    customHeaders: z
      .record(z.string(), z.string())
      .nullable()
      .optional()
      .describe(
        "Extra request headers. System headers always win. Values are encrypted and never returned.",
      ),
  })
  .strict();

export const updateWebhookBodySchema = z
  .object({
    targetUrl: z
      .url()
      .optional()
      .describe("HTTPS endpoint receiving event POSTs."),
    description: z.string().max(500).nullable().optional(),
    secret: webhookSecretSchema
      .nullable()
      .optional()
      .describe("New secret (rotates). Omit or null keeps the current one."),
    operations: z
      .array(z.string().min(1).max(200))
      .min(1)
      .optional()
      .describe("Event patterns like link.created, link.*, *.*."),
    customHeaders: z
      .record(z.string(), z.string().nullable())
      .nullable()
      .optional()
      .describe(
        "Extra request headers. Null clears all; a null value removes one header.",
      ),
    apiVersion: z
      .string()
      .max(20)
      .optional()
      .describe("New payload version pin for this endpoint."),
    enabled: z
      .boolean()
      .optional()
      .describe(
        "true re-enables an endpoint (clears an auto-disable and its failure count); false pauses deliveries.",
      ),
  })
  .strict();

const deliveryIdSchema = z
  .string()
  .describe("Delivery id (`spwh_…`), the same value sent as `webhook-id`.");

export const webhookDeliveryDetailSchema = z.object({
  id: deliveryIdSchema,
  eventId: z.string().nullable(),
  status: z.enum(WEBHOOK_DELIVERY_STATUSES),
  eventName: z.string(),
  httpStatus: z.number().int().nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
  requestBodyPreview: z.string().nullable(),
  responsePreview: z.string().nullable(),
  requestBodySha256: z.string().nullable(),
  responseBodySha256: z.string().nullable(),
  targetUrl: z.string().nullable(),
  attempts: z.array(
    z.object({
      attemptNo: z.number().int(),
      httpStatus: z.number().int().nullable(),
      error: z.string().nullable(),
      latencyMs: z.number().int().nullable(),
      startedAt: z.string(),
      finishedAt: z.string().nullable(),
      requestBodyPreview: z.string().nullable(),
      responsePreview: z.string().nullable(),
    }),
  ),
});

const webhookDeliverySchema = z.object({
  id: deliveryIdSchema,
  eventId: z.string().nullable(),
  status: z.enum(WEBHOOK_DELIVERY_STATUSES),
  eventName: z.string(),
  httpStatus: z.number().int().nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
});

/** List rows omit the bodies; the detail endpoint returns everything. */
function toDeliverySummary({
  requestBodyPreview: _request,
  responsePreview: _response,
  requestBodySha256: _requestHash,
  responseBodySha256: _responseHash,
  targetUrl: _targetUrl,
  ...summary
}: Delivery) {
  return summary;
}

const WEBHOOKS_SORT_KEY = "webhooks:createdAt";
const DELIVERIES_SORT_KEY = "webhook-deliveries:createdAt";

export const webhooksQuerySchema = cursorQuerySchema.strict();

export const deliveriesQuerySchema = cursorQuerySchema
  .extend({
    type: z
      .string()
      .min(1)
      .max(200)
      .optional()
      .describe("Only deliveries of this event type."),
  })
  .strict();

export const webhookDeliveriesPageSchema = cursorPageSchema(
  webhookDeliverySchema,
).extend({
  eventTypes: z
    .array(z.string())
    .describe("Event types this endpoint subscribes to (filter options)."),
});

export const webhookEventCatalogSchema = z.object({
  events: z.array(z.string()),
  byObject: z.record(z.string(), z.array(z.string())),
  apiVersion: z.string(),
  signing: z.object({
    spec: z.string(),
    headers: z.object({
      id: z.string(),
      timestamp: z.string(),
      signature: z.string(),
    }),
    scheme: z.string(),
    toleranceSeconds: z.number().int(),
  }),
});

export async function listWebhookEventsV1() {
  return NextResponse.json({
    data: {
      events: [...WEBHOOK_EVENT_NAMES],
      byObject: Object.fromEntries(
        Object.entries(WEBHOOK_EVENT_CATALOG).map(([object, actions]) => [
          object,
          [...actions],
        ]),
      ),
      apiVersion: HVELV_API_VERSION,
      signing: {
        spec: "https://www.standardwebhooks.com",
        headers: {
          id: WEBHOOK_HEADERS.ID,
          timestamp: WEBHOOK_HEADERS.TIMESTAMP,
          signature: WEBHOOK_HEADERS.SIGNATURE,
        },
        scheme:
          "v1,base64(HMAC-SHA256(base64decode(secret without whsec_), id.timestamp.body))",
        toleranceSeconds: WEBHOOK_TOLERANCE_SECONDS,
      },
    },
  });
}

export async function listWebhooksV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const query = webhooksQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  // Tenant-bound: a cursor from another workspace is a 400.
  const sortKey = `${WEBHOOKS_SORT_KEY}:${context.organizationId}`;
  const cursorInput = resolveForwardCursorInput(query);
  const rows = await webhookService.listWebhooks(actorFromApiKey(context), {
    take: query.limit + 1,
    after: decodeCursor(sortKey, cursorInput, "date"),
  });
  return NextResponse.json(
    cursorPage(
      rows,
      { limit: query.limit, sortKey },
      (webhook) => ({ at: webhook.createdAt, id: webhook.id }),
      webhookService.toWebhookJson,
    ),
  );
}

export async function createWebhookV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const body = createWebhookBodySchema.parse(await readJsonBody(request));
  const webhook = await webhookService.createWebhook(actorFromApiKey(context), {
    targetUrl: body.targetUrl,
    description: body.description,
    secret: body.secret,
    operations: body.operations,
    apiVersion: body.apiVersion,
    customHeaders: body.customHeaders,
  });
  return NextResponse.json(
    {
      data: {
        ...webhookService.toWebhookJson(webhook),
        secret: webhook.secret,
      },
    },
    {
      status: 201,
      headers: { Location: `/api/v1/webhooks/${webhook.id}` },
    },
  );
}

export async function getWebhookV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const rowVersion = await readRowVersion(
    VERSIONED.webhook,
    id,
    context.organizationId,
  );
  const webhook = await webhookService.findWebhook(
    actorFromApiKey(context),
    id,
  );
  if (!webhook) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return withRowVersion(
    NextResponse.json({ data: webhookService.toWebhookJson(webhook) }),
    rowVersion,
  );
}

export async function updateWebhookV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const body = updateWebhookBodySchema.parse(await readJsonBody(request));
  const webhook = await webhookService.updateWebhook(
    actorFromApiKey(context),
    routeParam(params, "id"),
    {
      targetUrl: body.targetUrl,
      description: body.description,
      secret: body.secret,
      operations: body.operations,
      apiVersion: body.apiVersion,
      customHeaders: body.customHeaders,
      enabled: body.enabled,
    },
    ifMatchVersion(request),
  );
  if (!webhook) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return NextResponse.json({ data: webhookService.toWebhookJson(webhook) });
}

export async function deleteWebhookV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const deleted = await webhookService.deleteWebhook(
    actorFromApiKey(context),
    routeParam(params, "id"),
    ifMatchVersion(request),
  );
  if (!deleted) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return new NextResponse(null, { status: 204 });
}

const rotateWebhookSecretSchema = z
  .object({ hard: z.boolean().optional() })
  .strict();

export async function rotateWebhookSecretV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const body = await readJsonBody(request).catch(() => ({}));
  const input = rotateWebhookSecretSchema.parse(body);
  const webhook = await webhookService.rotateWebhookSecret(
    actorFromApiKey(context),
    routeParam(params, "id"),
    { hard: input.hard ?? false },
  );
  if (!webhook) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return NextResponse.json({
    data: { ...webhookService.toWebhookJson(webhook), secret: webhook.secret },
  });
}

export async function listWebhookDeliveriesV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const webhookId = routeParam(params, "id");
  const query = deliveriesQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const cursorInput = resolveForwardCursorInput(query);
  // Endpoint-bound: the filter and endpoint define the cursor frame.
  const sortKey = `${DELIVERIES_SORT_KEY}:${webhookId}:${query.type ?? ""}`;
  const result = await webhookService.listWebhookDeliveries(
    actorFromApiKey(context),
    webhookId,
    {
      perPage: query.limit,
      type: query.type,
      after: decodeCursor(sortKey, cursorInput, "date"),
    },
  );
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  const nextCursor = result.next ? encodeCursor(sortKey, result.next) : null;
  return NextResponse.json({
    data: result.deliveries.map(toDeliverySummary),
    eventTypes: webhookService.deliveryEventTypes(result.webhook),
    pagination: {
      nextCursor,
      prevCursor: null,
      hasMore: result.hasMore,
      direction: "forward" as const,
    },
    pageInfo: cursorPageInfo(nextCursor, null),
  });
}

export async function retryDeliveryV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const result = await webhookService.retryDelivery(
    actorFromApiKey(context),
    routeParam(params, "id"),
    routeParam(params, "deliveryId"),
  );
  return NextResponse.json({ data: result }, { status: 202 });
}

export async function sendTestEventV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const result = await webhookService.sendTestEvent(
    actorFromApiKey(context),
    routeParam(params, "id"),
  );
  return NextResponse.json({ data: result }, { status: 202 });
}

export async function clearWebhookDeliveriesV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const deliveryIds = parseIdListParam(request.nextUrl.searchParams);
  const deleted = await webhookService.clearWebhookDeliveries(
    actorFromApiKey(context),
    routeParam(params, "id"),
    deliveryIds,
  );
  if (deleted === null) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return NextResponse.json({ data: { deleted } });
}

export async function getWebhookDeliveryV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const deliveryId = routeParam(params, "deliveryId");
  const delivery = await webhookService.getWebhookDelivery(
    actorFromApiKey(context),
    id,
    deliveryId,
  );
  if (!delivery) {
    throw new ApiError({ code: "not_found", message: "Delivery not found" });
  }
  return NextResponse.json({ data: delivery });
}
