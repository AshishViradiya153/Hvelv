/* @license Enterprise */

import "server-only";

import { logger, task } from "@trigger.dev/sdk/v3";

import { and, db, eq, inArray, lt, or } from "@hvelv/db";
import { WebhookDelivery } from "@hvelv/db/schema";
import { WEBHOOK_RUNNABLE_STATUSES } from "@hvelv/shared/webhooks/status";

import { sha256Hex } from "@/lib/crypto/sha256";
import {
  markDeliveryAbandoned,
  recordDeliveryOutcome,
} from "@/lib/webhooks/deliveryLedger";
import { recordEndpointHealth } from "@/lib/webhooks/endpointHealth";
import { buildOutbound } from "@/lib/webhooks/outbound";
import { openSigningKeys } from "@/lib/webhooks/signingKeys";
import type { WebhookCallTaskPayload } from "@/lib/webhooks/taskTypes";
import { assertDispatchUrl, isUnsafeUrlError } from "@/lib/webhooks/urlSafety";
import {
  postHvelvWebhook,
  truncateWebhookPreview,
  webhookStatusRetryable,
} from "@/lib/webhooks/webhookHttpDispatch";

const TASK_MAX_DURATION_SEC = 60;

/** Retryable failures back off ~12h; non-retryable 4xx, redirects, unsafe
 *  URLs and bad keys never retry (408/409/425/429 do). */
const TASK_RETRY = {
  maxAttempts: 8,
  minTimeoutInMs: 60_000,
  maxTimeoutInMs: 6 * 60 * 60_000,
  factor: 3,
  randomize: true,
} as const;

export const webhookCall = task({
  id: "webhook-call",
  maxDuration: TASK_MAX_DURATION_SEC,
  retry: { ...TASK_RETRY },
  // After the last attempt, including crashes that never recorded an outcome.
  onFailure: async ({
    payload,
    error,
  }: {
    payload: WebhookCallTaskPayload;
    error: unknown;
  }) => {
    await markDeliveryAbandoned(
      payload.deliveryId,
      `Delivery abandoned: ${error instanceof Error ? error.message : String(error)}`,
    ).catch((ledgerError: unknown) => {
      logger.error("Webhook delivery abandon mark failed", {
        deliveryId: payload.deliveryId,
        error:
          ledgerError instanceof Error
            ? ledgerError.message
            : String(ledgerError),
      });
    });
  },
  run: async (payload: WebhookCallTaskPayload, { ctx }) => {
    const attemptNumber = ctx.attempt.number;
    const isFinalAttempt = attemptNumber >= TASK_RETRY.maxAttempts;

    const endpoint = await db.query.WebhookEndpoint.findFirst({
      columns: {
        id: true,
        targetUrl: true,
        secret: true,
        previousSecret: true,
        secretRotatedAt: true,
        disabledAt: true,
        apiVersion: true,
        customHeaders: true,
      },
      where: { id: payload.webhookId, organizationId: payload.organizationId },
    });

    if (!endpoint) {
      logger.warn("Webhook endpoint not found", {
        webhookId: payload.webhookId,
        organizationId: payload.organizationId,
      });
      // Terminal outcome (no-op if the delivery row is also gone): leaving
      // the row pending would strand it forever with no DLQ/replay path.
      await recordDeliveryOutcome({
        deliveryId: payload.deliveryId,
        status: "failed",
        httpStatus: null,
        error: "Endpoint not found (deleted before delivery)",
        requestBodyPreview: null,
        requestBodySha256: null,
        responsePreview: null,
        responseBodySha256: null,
      }).catch(() => {});
      return { skipped: true as const, reason: "endpoint_not_found" as const };
    }

    const delivery = await db.query.WebhookDelivery.findFirst({
      columns: { status: true, apiVersion: true },
      where: {
        deliveryId: payload.deliveryId,
        organizationId: payload.organizationId,
        webhookId: payload.webhookId,
      },
    });
    if (!delivery) {
      return { skipped: true as const, reason: "delivery_missing" as const };
    }
    if (delivery.status === "succeeded") {
      return { skipped: true as const, reason: "already_succeeded" as const };
    }

    // Atomic claim: only one in-flight run may POST for this delivery.
    // A stale `running` claim (>15 min) can be stolen after a crashed run.
    const attemptStartedAt = new Date();
    const stealBefore = new Date(Date.now() - 15 * 60_000);
    const [claimed] = await db
      .update(WebhookDelivery)
      .set({ status: "running", lastAttemptAt: attemptStartedAt })
      .where(
        and(
          eq(WebhookDelivery.deliveryId, payload.deliveryId),
          or(
            inArray(WebhookDelivery.status, WEBHOOK_RUNNABLE_STATUSES),
            and(
              eq(WebhookDelivery.status, "running"),
              lt(WebhookDelivery.lastAttemptAt, stealBefore),
            ),
          ),
        ),
      )
      .returning({ id: WebhookDelivery.id });
    if (!claimed) {
      // Terminal rows never churn through retries: re-read and bow out. Fresh-running rows throw so
      // the retry can steal the claim; the periodic sweep is the backstop if retries exhaust.
      const current = await db.query.WebhookDelivery.findFirst({
        columns: { status: true },
        where: {
          deliveryId: payload.deliveryId,
          organizationId: payload.organizationId,
          webhookId: payload.webhookId,
        },
      });
      if (
        !current ||
        current.status === "succeeded" ||
        current.status === "failed"
      ) {
        return {
          skipped: true as const,
          reason:
            current?.status === "failed"
              ? "already_failed"
              : "already_succeeded",
        };
      }
      throw new Error(
        `Delivery ${payload.deliveryId} is already running or finished`,
      );
    }

    if (endpoint.disabledAt) {
      logger.warn("Webhook endpoint disabled, skipping delivery", {
        webhookId: payload.webhookId,
        organizationId: payload.organizationId,
      });
      await recordDeliveryOutcome({
        deliveryId: payload.deliveryId,
        startedAt: attemptStartedAt,
        status: "failed",
        httpStatus: null,
        error: "Endpoint is disabled",
        requestBodyPreview: null,
        requestBodySha256: null,
        responsePreview: null,
        responseBodySha256: null,
        targetUrl: endpoint.targetUrl,
      });
      return { skipped: true as const, reason: "endpoint_disabled" as const };
    }

    const endpointHealth = {
      organizationId: payload.organizationId,
      webhookId: endpoint.id,
    };

    const [orgRow, actorUser] = await Promise.all([
      db.query.Organization.findFirst({
        columns: { slug: true, name: true },
        where: { id: payload.organizationId },
      }),
      payload.userId
        ? db.query.User.findFirst({
            columns: { machineOrganizationId: true },
            where: { id: payload.userId },
          })
        : null,
    ]);
    const outboundPayload = buildOutbound({
      organizationId: payload.organizationId,
      webhookId: endpoint.id,
      eventId: payload.eventId,
      eventName: payload.eventName,
      eventDate: payload.eventDateIso,
      record: payload.record,
      apiVersion: delivery.apiVersion ?? endpoint.apiVersion,
      workspace: payload.workspace,
      userId: payload.userId,
      updatedFields: payload.updatedFields,
      // Snapshot identity wins so retries after a rename stay consistent
      // with the workspace snapshot in the same payload.
      organization: payload.workspace ?? {
        slug: orgRow?.slug ?? "",
        name: orgRow?.name ?? "",
      },
      actor: payload.userId
        ? {
            type: actorUser?.machineOrganizationId ? "API_KEY" : "USER",
            id: payload.userId,
          }
        : null,
    });
    const rawBody = JSON.stringify(outboundPayload);
    const rawBodySha256 = sha256Hex(rawBody);
    // Bounded; the outbox already keeps the full payload as long.
    const requestBodyPreview = truncateWebhookPreview(rawBody);

    async function recordFailure(params: {
      error: string;
      httpStatus: number | null;
      responsePreview: string | null;
      responseBodySha256: string | null;
      retryable: boolean;
      // Pre-send failures pass null: the built body never left the process.
      requestBodySha256?: string | null | undefined;
      targetUrl?: string | undefined;
    }) {
      const final = !params.retryable || isFinalAttempt;
      const applied = await recordDeliveryOutcome({
        deliveryId: payload.deliveryId,
        startedAt: attemptStartedAt,
        latencyMs: Date.now() - attemptStartedAt.getTime(),
        status: final ? "failed" : "retrying",
        httpStatus: params.httpStatus,
        error: params.error,
        requestBodyPreview,
        requestBodySha256:
          params.requestBodySha256 === undefined
            ? rawBodySha256
            : params.requestBodySha256,
        responsePreview: params.responsePreview,
        responseBodySha256: params.responseBodySha256,
        targetUrl: params.targetUrl,
      });
      // One failed delivery, not one failure per retry attempt — and only
      // the claim owner may move endpoint health (a fenced-out stale
      // holder must not poison or reset it).
      if (final && applied) {
        await recordEndpointHealth({
          ...endpointHealth,
          success: false,
          lastError: params.error,
        });
      }
    }

    let keys: ReturnType<typeof openSigningKeys>;
    try {
      keys = openSigningKeys(endpoint);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Invalid webhook secret";
      await recordFailure({
        error: `Non-retryable key error: ${message}`,
        httpStatus: null,
        responsePreview: null,
        responseBodySha256: null,
        retryable: false,
        requestBodySha256: null,
        targetUrl: endpoint.targetUrl,
      });
      return {
        ok: false as const,
        retryable: false as const,
        reason: "key_error" as const,
      };
    }

    let dispatchUrl: Awaited<ReturnType<typeof assertDispatchUrl>>;
    try {
      dispatchUrl = await assertDispatchUrl(endpoint.targetUrl);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unsafe webhook URL";
      // A refused target never heals; a DNS failure usually does.
      const retryable = !isUnsafeUrlError(error);
      await recordFailure({
        error: message,
        httpStatus: null,
        responsePreview: null,
        responseBodySha256: null,
        retryable,
        requestBodySha256: null,
        targetUrl: endpoint.targetUrl,
      });
      if (retryable) throw new Error(message, { cause: error });
      return {
        ok: false as const,
        retryable: false as const,
        reason: "unsafe_url" as const,
      };
    }

    let response: Response;
    try {
      response = await postHvelvWebhook({
        targetUrl: endpoint.targetUrl,
        jsonBody: rawBody,
        secret: keys.secret,
        previousSecrets: keys.previousSecrets,
        deliveryId: payload.deliveryId,
        customHeaders: keys.customHeaders,
        pinned: dispatchUrl.pinned,
        apiVersion: delivery.apiVersion ?? endpoint.apiVersion,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Network error";
      // Remaining dispatch throws are network/timeout/transient-DNS: retryable.
      await recordFailure({
        error: message,
        httpStatus: null,
        responsePreview: null,
        responseBodySha256: null,
        retryable: true,
        targetUrl: endpoint.targetUrl,
      });
      throw new Error(message, { cause: error });
    }

    const httpStatus = response.status;
    const responseBody = await response.text().catch(() => "");
    const responseBodySha256 = sha256Hex(responseBody);
    const responsePreview = truncateWebhookPreview(responseBody);

    if (response.status >= 300 && response.status < 400) {
      const error = `Non-retryable HTTP ${response.status} (redirects not allowed)`;
      await recordFailure({
        error,
        httpStatus,
        responsePreview,
        responseBodySha256,
        retryable: false,
        targetUrl: endpoint.targetUrl,
      });
      return { ok: false as const, retryable: false as const };
    }

    if (response.status >= 200 && response.status < 300) {
      const applied = await recordDeliveryOutcome({
        deliveryId: payload.deliveryId,
        startedAt: attemptStartedAt,
        latencyMs: Date.now() - attemptStartedAt.getTime(),
        status: "succeeded",
        httpStatus,
        error: null,
        requestBodyPreview,
        requestBodySha256: rawBodySha256,
        responsePreview,
        responseBodySha256,
        targetUrl: endpoint.targetUrl,
      });
      if (applied) {
        await recordEndpointHealth({ ...endpointHealth, success: true });
      }
      return { ok: true as const };
    }

    const isRetryable = webhookStatusRetryable(response.status);
    const error = isRetryable
      ? `Retryable HTTP ${response.status}`
      : `Non-retryable HTTP ${response.status}`;

    await recordFailure({
      error,
      httpStatus,
      responsePreview,
      responseBodySha256,
      retryable: isRetryable,
      targetUrl: endpoint.targetUrl,
    });

    if (!isRetryable) {
      return { ok: false as const, retryable: false as const };
    }

    throw new Error(error);
  },
});
