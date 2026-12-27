/* @license Enterprise */

import "server-only";

import { and, db, eq, lt, ne, or, sql } from "@hvelv/db";
import { WebhookDelivery, WebhookDeliveryAttempt } from "@hvelv/db/schema";
import type { WebhookDeliveryStatus } from "@hvelv/shared/webhooks/status";

import { withRetry } from "@/lib/utils/retry";
import { sealPreview } from "@/lib/webhooks/delivery";

const LEDGER_WRITE_ATTEMPTS = 3;

/** Record one attempt outcome. `UPDATE … RETURNING` drives attemptNo, so concurrent writes
 * cannot mint duplicates or phantom attempts. */
export async function recordDeliveryOutcome(args: {
  deliveryId: string;
  status: Exclude<WebhookDeliveryStatus, "pending" | "running">;
  httpStatus: number | null;
  error: string | null;
  requestBodyPreview: string | null;
  requestBodySha256: string | null;
  responsePreview: string | null;
  responseBodySha256: string | null;
  latencyMs?: number | null | undefined;
  startedAt?: Date | undefined;
  targetUrl?: string | undefined;
}): Promise<boolean> {
  const outcome = await withRetry(
    () =>
      db.transaction(async (tx) => {
        const [updated] = await tx
          .update(WebhookDelivery)
          .set({
            status: args.status,
            attempts: sql`${WebhookDelivery.attempts} + 1`,
            lastHttpStatus: args.httpStatus,
            lastError: args.error,
            requestBodyPreview: sealPreview(args.requestBodyPreview),
            requestBodySha256: args.requestBodySha256,
            responsePreview: sealPreview(args.responsePreview),
            responseBodySha256: args.responseBodySha256,
            lastAttemptAt: new Date(),
            ...(args.targetUrl !== undefined
              ? { targetUrl: args.targetUrl }
              : {}),
          })
          .where(
            // Success is terminal; with a claim stamp, only that claim may
            // record (a stolen claim must not overwrite/double-count).
            and(
              eq(WebhookDelivery.deliveryId, args.deliveryId),
              ...(args.status === "succeeded"
                ? []
                : [ne(WebhookDelivery.status, "succeeded")]),
              ...(args.startedAt
                ? [eq(WebhookDelivery.lastAttemptAt, args.startedAt)]
                : []),
            ),
          )
          .returning({
            id: WebhookDelivery.id,
            organizationId: WebhookDelivery.organizationId,
            attempts: WebhookDelivery.attempts,
          });
        if (!updated) return false;
        await tx
          .insert(WebhookDeliveryAttempt)
          .values({
            organizationId: updated.organizationId,
            deliveryId: updated.id,
            attemptNo: updated.attempts,
            startedAt: args.startedAt ?? new Date(),
            finishedAt: new Date(),
            httpStatus: args.httpStatus,
            latencyMs: args.latencyMs ?? null,
            error: args.error,
            requestBodyPreview: sealPreview(args.requestBodyPreview),
            requestBodySha256: args.requestBodySha256,
            responsePreview: sealPreview(args.responsePreview),
            responseBodySha256: args.responseBodySha256,
          })
          .onConflictDoNothing();
        return true;
      }),
    {
      label: "webhook delivery ledger write",
      attempts: LEDGER_WRITE_ATTEMPTS,
      shouldRetry: () => true,
    },
  );

  if (!outcome.ok) {
    throw new Error(
      `Webhook delivery outcome could not be recorded for ${args.deliveryId}`,
      { cause: outcome.error },
    );
  }
  return outcome.value;
}

/** Backstop for crashed runs: stale pending/running rows only, fenced. */
export async function markDeliveryAbandoned(
  deliveryId: string,
  error: string,
): Promise<boolean> {
  let abandoned = false;
  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(WebhookDelivery)
      .set({
        status: "failed",
        attempts: sql`${WebhookDelivery.attempts} + 1`,
        lastError: error,
        lastAttemptAt: new Date(),
      })
      .where(
        and(
          eq(WebhookDelivery.deliveryId, deliveryId),
          or(
            eq(WebhookDelivery.status, "pending"),
            and(
              eq(WebhookDelivery.status, "running"),
              lt(
                WebhookDelivery.lastAttemptAt,
                new Date(Date.now() - 15 * 60_000),
              ),
            ),
          ),
        ),
      )
      .returning({
        id: WebhookDelivery.id,
        organizationId: WebhookDelivery.organizationId,
        attempts: WebhookDelivery.attempts,
      });
    if (!updated) return;
    await tx
      .insert(WebhookDeliveryAttempt)
      .values({
        organizationId: updated.organizationId,
        deliveryId: updated.id,
        attemptNo: updated.attempts,
        startedAt: new Date(),
        finishedAt: new Date(),
        httpStatus: null,
        latencyMs: null,
        error,
        requestBodyPreview: null,
        requestBodySha256: null,
        responsePreview: null,
        responseBodySha256: null,
      })
      .onConflictDoNothing();
    abandoned = true;
  });
  return abandoned;
}
