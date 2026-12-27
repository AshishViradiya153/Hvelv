/* @license Enterprise */

import "server-only";

import { logger } from "@trigger.dev/sdk/v3";

import { and, db, eq, gt, isNotNull, isNull, or, sql } from "@hvelv/db";
import { WebhookEndpoint } from "@hvelv/db/schema";

/** Disable after 5 days without success AND >=5 consecutive failures (both must hold). */
const AUTO_DISABLE_AFTER_MS = 5 * 24 * 60 * 60 * 1000;
const AUTO_DISABLE_MIN_FAILURES = 5;

function shouldAutoDisable(
  failingSince: Date | null,
  consecutiveFailures: number,
  now: Date,
): boolean {
  return (
    failingSince !== null &&
    consecutiveFailures >= AUTO_DISABLE_MIN_FAILURES &&
    now.getTime() - failingSince.getTime() >= AUTO_DISABLE_AFTER_MS
  );
}

/** Skips the write when already healthy. */
async function recordSuccess(args: {
  organizationId: string;
  webhookId: string;
}): Promise<void> {
  await db
    .update(WebhookEndpoint)
    .set({ consecutiveFailures: 0, failingSince: null })
    .where(
      and(
        eq(WebhookEndpoint.id, args.webhookId),
        eq(WebhookEndpoint.organizationId, args.organizationId),
        or(
          gt(WebhookEndpoint.consecutiveFailures, 0),
          isNotNull(WebhookEndpoint.failingSince),
        ),
      ),
    );
}

async function recordFailure(args: {
  organizationId: string;
  webhookId: string;
  lastError: string | null;
}): Promise<void> {
  // Atomic, so concurrent deliveries keep the count and streak start.
  const [row] = await db
    .update(WebhookEndpoint)
    .set({
      consecutiveFailures: sql`${WebhookEndpoint.consecutiveFailures} + 1`,
      failingSince: sql`coalesce(${WebhookEndpoint.failingSince}, now())`,
    })
    .where(
      and(
        eq(WebhookEndpoint.id, args.webhookId),
        eq(WebhookEndpoint.organizationId, args.organizationId),
      ),
    )
    .returning({
      consecutiveFailures: WebhookEndpoint.consecutiveFailures,
      failingSince: WebhookEndpoint.failingSince,
    });
  if (
    !row ||
    !shouldAutoDisable(row.failingSince, row.consecutiveFailures, new Date())
  )
    return;

  // Conditional set: only the first crosser notifies, so no duplicate emails.
  const [disabled] = await db
    .update(WebhookEndpoint)
    .set({ disabledAt: new Date(), disabledReason: "AUTO_DISABLED" })
    .where(
      and(
        eq(WebhookEndpoint.id, args.webhookId),
        eq(WebhookEndpoint.organizationId, args.organizationId),
        isNull(WebhookEndpoint.disabledAt),
        // Snapshot fence: a concurrent success reset must cancel the disable.
        sql`${WebhookEndpoint.failingSince} = ${row.failingSince}`,
      ),
    )
    .returning({ id: WebhookEndpoint.id });
  if (!disabled) return;

  logger.warn("Webhook endpoint auto-disabled after failing continuously", {
    webhookId: args.webhookId,
    organizationId: args.organizationId,
    consecutiveFailures: row.consecutiveFailures,
    failingSince: row.failingSince?.toISOString(),
  });
  // Email and in-app notification are independent: neither starves the other.
  const { notifyEndpointDisabled } =
    await import("@/lib/emails/sendWebhookDisabled");
  const { emit, notifyWebhookDisabled } =
    await import("@/features/notifications/server/emitters");
  await Promise.allSettled([
    notifyEndpointDisabled({
      organizationId: args.organizationId,
      webhookId: args.webhookId,
      failureCount: row.consecutiveFailures,
      lastError: args.lastError,
    }),
    emit("webhook:disabled", () =>
      notifyWebhookDisabled(args.organizationId, args.webhookId),
    ),
  ]);
}

/** Endpoint health after one finished delivery. Never throws. */
export async function recordEndpointHealth(args: {
  organizationId: string;
  webhookId: string;
  success: boolean;
  lastError?: string | null | undefined;
}): Promise<void> {
  try {
    if (args.success) {
      await recordSuccess({
        organizationId: args.organizationId,
        webhookId: args.webhookId,
      });
    } else
      await recordFailure({
        organizationId: args.organizationId,
        webhookId: args.webhookId,
        lastError: args.lastError ?? null,
      });
  } catch (error) {
    logger.error("Webhook endpoint health update failed", {
      webhookId: args.webhookId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Sweep endpoints whose failure streak passed the auto-disable window but went quiet
 * before any further failure could trigger the check. */
export async function sweepAutoDisableEndpoints(): Promise<number> {
  const cutoff = new Date(Date.now() - AUTO_DISABLE_AFTER_MS);
  const candidates = await db
    .select({
      id: WebhookEndpoint.id,
      organizationId: WebhookEndpoint.organizationId,
      consecutiveFailures: WebhookEndpoint.consecutiveFailures,
      failingSince: WebhookEndpoint.failingSince,
    })
    .from(WebhookEndpoint)
    .where(
      and(
        isNull(WebhookEndpoint.disabledAt),
        isNotNull(WebhookEndpoint.failingSince),
        gt(WebhookEndpoint.consecutiveFailures, AUTO_DISABLE_MIN_FAILURES - 1),
        sql`${WebhookEndpoint.failingSince} <= ${cutoff}`,
      ),
    )
    .limit(100);
  let disabled = 0;
  for (const row of candidates) {
    const [updated] = await db
      .update(WebhookEndpoint)
      .set({ disabledAt: new Date(), disabledReason: "AUTO_DISABLED" })
      .where(
        and(
          eq(WebhookEndpoint.id, row.id),
          isNull(WebhookEndpoint.disabledAt),
          gt(
            WebhookEndpoint.consecutiveFailures,
            AUTO_DISABLE_MIN_FAILURES - 1,
          ),
          sql`${WebhookEndpoint.failingSince} <= ${cutoff}`,
        ),
      )
      .returning({ id: WebhookEndpoint.id });
    if (!updated) continue;
    disabled += 1;
    logger.warn("Webhook endpoint auto-disabled by sweep", {
      webhookId: row.id,
      consecutiveFailures: row.consecutiveFailures,
    });
    const { notifyEndpointDisabled } =
      await import("@/lib/emails/sendWebhookDisabled");
    const { emit, notifyWebhookDisabled } =
      await import("@/features/notifications/server/emitters");
    await Promise.allSettled([
      notifyEndpointDisabled({
        organizationId: row.organizationId,
        webhookId: row.id,
        failureCount: row.consecutiveFailures,
        lastError: "Endpoint auto-disabled after 5 days of continuous failures",
      }),
      emit("webhook:disabled", () =>
        notifyWebhookDisabled(row.organizationId, row.id),
      ),
    ]);
  }
  return disabled;
}
