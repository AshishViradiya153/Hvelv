import "server-only";

import { count, db, desc, eq } from "@hvelv/db";
import { WebhookEndpoint } from "@hvelv/db/schema";
import { HVELV_API_VERSION } from "@hvelv/shared/application";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";
import {
  mergeWebhookHeaders,
  normalizeWebhookHeaders,
  type WebhookHeaderPatch,
} from "@hvelv/shared/webhooks/delivery-options";
import { generateWebhookSecret } from "@hvelv/shared/webhooks/verify";

import { type ApiActor } from "@/features/auth/server";
import { assertFeatureAllowed } from "@/features/billing/server";
import { keysetCondition, type CursorPosition } from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { claimRowVersion, VERSIONED } from "@/lib/api/rowVersion";
import {
  auditWebhookCreated,
  auditWebhookDeleted,
  auditWebhookSecretRotated,
  auditWebhookUpdated,
} from "@/lib/audit/webhookAudit";
import { enc } from "@/lib/crypto/encrypt";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { andAll } from "@/lib/db/sqlPredicates";
import { openHeaders, sealHeaders } from "@/lib/webhooks/customHeaders";
import { assertUrlSafe } from "@/lib/webhooks/urlSafety";

import { endpointColumns, HEALTH_RESET, ownedBy } from "./shared";
import {
  assertOrgScope,
  assertWebhookManager,
  cleanSecret,
  headersOrThrow,
  normalizeOperationsOrThrow,
  packPreviousSecrets,
  toWebhook,
  type Webhook,
} from "./webhooksShared";

/** No window: every endpoint (hard cap 500). With one: take = page size + 1, clamped. */
export async function listWebhooks(
  actor: ApiActor,
  window?: { take: number; after?: CursorPosition | undefined },
): Promise<Webhook[]> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  const query = db
    .select(endpointColumns)
    .from(WebhookEndpoint)
    .where(
      andAll(
        eq(WebhookEndpoint.organizationId, actor.organizationId),
        ...(window?.after
          ? [
              keysetCondition(
                WebhookEndpoint.createdAt,
                WebhookEndpoint.id,
                window.after,
                "desc",
              ),
            ]
          : []),
      ),
    )
    .orderBy(desc(WebhookEndpoint.createdAt), desc(WebhookEndpoint.id));
  const rows = window
    ? await query.limit(
        clampListPerPage(window.take, {
          defaultPerPage: 25,
          maxPerPage: 101,
        }),
      )
    : await query.limit(500);
  return rows.map(toWebhook);
}

export async function findWebhook(
  actor: ApiActor,
  id: string,
): Promise<Webhook | null> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  const [row] = await db
    .select(endpointColumns)
    .from(WebhookEndpoint)
    .where(ownedBy(actor, id))
    .limit(1);
  return row ? toWebhook(row) : null;
}

export type NewWebhook = {
  targetUrl: string;
  description?: string | null | undefined;
  secret?: string | null | undefined;
  operations: string[];
  apiVersion?: string | undefined;
  customHeaders?: Record<string, string> | null | undefined;
};

export async function createWebhook(
  actor: ApiActor,
  input: NewWebhook,
): Promise<Webhook & { secret: string }> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  await assertFeatureAllowed(
    actor.organizationId,
    "webhooks",
    "Webhooks require the Business+ plan. Upgrade to create webhooks.",
  );
  let targetUrl: string;
  try {
    // Store the normalized href so create-time and dispatch-time parse
    // the identical string (WHATWG normalization is idempotent).
    targetUrl = assertUrlSafe(input.targetUrl).href;
  } catch (e) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: e instanceof Error ? e.message : "Invalid webhook URL",
    });
  }
  if (
    input.apiVersion !== undefined &&
    input.apiVersion !== HVELV_API_VERSION
  ) {
    throw new ApiError({
      code: "bad_request",
      message: `Unknown apiVersion "${input.apiVersion}". Supported: ${HVELV_API_VERSION}`,
    });
  }
  const operations = normalizeOperationsOrThrow(input.operations);
  if (operations.length === 0) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Add at least one filter",
    });
  }
  // An endpoint without a secret delivers unsigned payloads that anyone
  // knowing the target URL can forge, so one is always present.
  const secret = cleanSecret(input.secret) ?? generateWebhookSecret();
  const customHeaders = headersOrThrow(() =>
    normalizeWebhookHeaders(input.customHeaders),
  );
  // Count + insert under a per-org advisory lock: concurrent creates at
  // the cap must serialize instead of both passing the count.
  const row = await db.transaction(async (tx) => {
    await advisoryXactLock(
      tx,
      `webhook-endpoint-create:${actor.organizationId}`,
    );
    const [countRow] = await tx
      .select({ value: count() })
      .from(WebhookEndpoint)
      .where(eq(WebhookEndpoint.organizationId, actor.organizationId));
    if ((countRow?.value ?? 0) >= 500) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: "Webhook limit reached (500 endpoints)",
      });
    }
    const [inserted] = await tx
      .insert(WebhookEndpoint)
      .values({
        organizationId: actor.organizationId,
        targetUrl,
        description: input.description ?? null,
        secret: enc(secret),
        operations,
        ...(input.apiVersion ? { apiVersion: input.apiVersion } : {}),
        customHeaders: sealHeaders(customHeaders),
      })
      .returning(endpointColumns);
    return inserted ?? null;
  });
  if (!row) {
    throw new ApiError({
      code: "bad_request",
      message: "Webhook create failed",
    });
  }
  void auditWebhookCreated({
    organizationId: actor.organizationId,
    actor,
    webhookId: row.id,
    targetUrl: row.targetUrl,
  });
  return { ...toWebhook(row), secret };
}

export type WebhookPatch = {
  apiVersion?: string | undefined;
  targetUrl?: string | undefined;
  description?: string | null | undefined;
  secret?: string | null | undefined;
  operations?: string[] | undefined;
  /** Merge patch; null clears every header. */
  customHeaders?: WebhookHeaderPatch | null | undefined;
  enabled?: boolean | undefined;
};

function validatedWebhookUrl(value: string): string {
  try {
    return assertUrlSafe(value).href;
  } catch (e) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: e instanceof Error ? e.message : "Invalid webhook URL",
    });
  }
}

export async function updateWebhook(
  actor: ApiActor,
  id: string,
  input: WebhookPatch,
  ifMatch?: number | null,
): Promise<Webhook | null> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  await assertFeatureAllowed(
    actor.organizationId,
    "webhooks",
    "Webhooks require the Business+ plan. Upgrade to manage webhooks.",
  );
  if (
    input.targetUrl === undefined &&
    input.description === undefined &&
    input.secret === undefined &&
    input.operations === undefined &&
    input.customHeaders === undefined &&
    input.apiVersion === undefined &&
    input.enabled === undefined
  ) {
    throw new ApiError({ code: "bad_request", message: "No fields to update" });
  }
  const targetUrl =
    input.targetUrl !== undefined
      ? validatedWebhookUrl(input.targetUrl)
      : undefined;
  let operations: string[] | undefined;
  if (input.operations !== undefined) {
    operations = normalizeOperationsOrThrow(input.operations);
    if (operations.length === 0) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: "Add at least one filter",
      });
    }
  }
  if (
    input.apiVersion !== undefined &&
    input.apiVersion !== HVELV_API_VERSION
  ) {
    throw new ApiError({
      code: "bad_request",
      message: `Unknown apiVersion "${input.apiVersion}". Supported: ${HVELV_API_VERSION}`,
    });
  }
  // An omitted or blank secret keeps the current one. Editing an endpoint
  // must not silently stop signing its deliveries; a new secret rotates.
  const secret = cleanSecret(input.secret) ?? undefined;

  const { row: updated, wasDisabled } = await db.transaction(async (tx) => {
    await claimRowVersion(
      tx,
      VERSIONED.webhook,
      id,
      actor.organizationId,
      ifMatch,
    );
    const existingRows = await tx
      .select({
        id: WebhookEndpoint.id,
        targetUrl: WebhookEndpoint.targetUrl,
        operations: WebhookEndpoint.operations,
        secret: WebhookEndpoint.secret,
        previousSecret: WebhookEndpoint.previousSecret,
        customHeaders: WebhookEndpoint.customHeaders,
        disabledAt: WebhookEndpoint.disabledAt,
      })
      .from(WebhookEndpoint)
      .where(ownedBy(actor, id))
      .for("update");
    const existing = existingRows[0];
    if (!existing) return { row: null, wasDisabled: false };
    const wasDisabled = existing.disabledAt !== null;
    const patch = input.customHeaders;
    const customHeaders =
      patch === undefined
        ? undefined
        : patch === null
          ? null
          : headersOrThrow(() =>
              mergeWebhookHeaders(openHeaders(existing.customHeaders), patch),
            );
    const targetChanged =
      targetUrl !== undefined && targetUrl !== existing.targetUrl;
    const operationsChanged =
      operations !== undefined &&
      operations.join("\u0000") !== (existing.operations ?? []).join("\u0000");
    // Re-enable only when the endpoint itself changed; a description/secret tweak
    // must not silently resurrect a broken endpoint.
    const healthReset = targetChanged || operationsChanged ? HEALTH_RESET : {};
    const [row] = await tx
      .update(WebhookEndpoint)
      .set({
        ...(targetUrl !== undefined ? { targetUrl } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(secret !== undefined
          ? {
              secret: enc(secret),
              previousSecret: packPreviousSecrets(existing),
              secretRotatedAt: new Date(),
            }
          : {}),
        ...(operations !== undefined ? { operations } : {}),
        ...(input.apiVersion !== undefined
          ? { apiVersion: input.apiVersion }
          : {}),
        ...(customHeaders !== undefined
          ? { customHeaders: sealHeaders(customHeaders) }
          : {}),
        ...healthReset,
        // After healthReset: an explicit pause wins over a config-change reset.
        ...(input.enabled === true
          ? HEALTH_RESET
          : input.enabled === false
            ? { disabledAt: new Date(), disabledReason: "MANUAL" }
            : {}),
        updatedAt: new Date(),
      })
      .where(ownedBy(actor, id))
      .returning(endpointColumns);
    return { row: row ?? null, wasDisabled };
  });
  if (!updated) return null;
  if (wasDisabled && !updated.disabledAt) {
    // Re-enabled (explicitly or via health reset): unpark paused rows.
    const { unpauseDisabledDeliveries } =
      await import("@/lib/webhooks/deliver");
    await unpauseDisabledDeliveries({
      organizationId: actor.organizationId,
      webhookId: updated.id,
    }).catch((error: unknown) =>
      console.error("[webhooks] unpause deliveries failed", {
        webhookId: updated.id,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }
  void auditWebhookUpdated({
    organizationId: actor.organizationId,
    actor,
    webhookId: updated.id,
    targetUrl: updated.targetUrl,
  });
  if (secret !== undefined) {
    void auditWebhookSecretRotated({
      organizationId: actor.organizationId,
      actor,
      webhookId: updated.id,
      targetUrl: updated.targetUrl,
    });
  }
  return toWebhook(updated);
}

/** Old secret signs during the 24h overlap; hard:true drops it now. Never re-enables. */
export async function rotateWebhookSecret(
  actor: ApiActor,
  id: string,
  opts?: { hard?: boolean | undefined },
): Promise<(Webhook & { secret: string }) | null> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  await assertFeatureAllowed(
    actor.organizationId,
    "webhooks",
    "Webhooks require the Business+ plan. Upgrade to manage webhooks.",
  );
  const newSecret = generateWebhookSecret();
  const rotated = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        secret: WebhookEndpoint.secret,
        previousSecret: WebhookEndpoint.previousSecret,
      })
      .from(WebhookEndpoint)
      .where(ownedBy(actor, id))
      .for("update");
    if (!existing) return null;
    const [row] = await tx
      .update(WebhookEndpoint)
      .set({
        previousSecret: opts?.hard ? null : packPreviousSecrets(existing),
        secret: enc(newSecret),
        secretRotatedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(ownedBy(actor, id))
      .returning(endpointColumns);
    return row ?? null;
  });
  if (!rotated) return null;
  // Audit after commit, like every other path — never inside the write tx.
  void auditWebhookSecretRotated({
    organizationId: actor.organizationId,
    actor,
    webhookId: rotated.id,
    targetUrl: rotated.targetUrl,
  });
  return { ...toWebhook(rotated), secret: newSecret };
}

export async function deleteWebhook(
  actor: ApiActor,
  id: string,
  ifMatch?: number | null,
): Promise<boolean> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  const deleted = await db.transaction(async (tx) => {
    await claimRowVersion(
      tx,
      VERSIONED.webhook,
      id,
      actor.organizationId,
      ifMatch,
    );
    return tx
      .delete(WebhookEndpoint)
      .where(ownedBy(actor, id))
      .returning({ id: WebhookEndpoint.id });
  });
  if (deleted.length > 0) {
    void auditWebhookDeleted({
      organizationId: actor.organizationId,
      actor,
      webhookId: id,
      targetUrl: null,
    });
  }
  return deleted.length > 0;
}
