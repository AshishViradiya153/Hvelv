import "server-only";

import { db } from "@hvelv/db";
import { normalizeWebhookPatterns } from "@hvelv/shared/webhooks/operation-patterns";
import { isValidWebhookSecret } from "@hvelv/shared/webhooks/verify";

import { isAdmin } from "@/features/auth";
import { assertOrgScoped, type ApiActor } from "@/features/auth/server";
import { ApiError } from "@/lib/api/errors";
import { triggerRegionFromOrg } from "@/lib/trigger/utils/status";
import { headerNames } from "@/lib/webhooks/customHeaders";
import { WEBHOOK_SECRET_OVERLAP_MS } from "@/lib/webhooks/signingKeys";

export interface Webhook {
  id: string;
  targetUrl: string;
  description: string | null;
  operations: string[];
  hasSecret: boolean;
  secretRotatedAt: Date | null;
  consecutiveFailures: number;
  failingSince: Date | null;
  disabledAt: Date | null;
  disabledReason: string | null;
  apiVersion: string;
  customHeaderNames: string[];
  createdAt: Date;
  updatedAt: Date;
}

type EndpointRow = {
  id: string;
  targetUrl: string;
  description: string | null;
  operations: string[] | null;
  hasSecret: boolean;
  secretRotatedAt: Date | null;
  consecutiveFailures: number;
  failingSince: Date | null;
  disabledAt: Date | null;
  disabledReason: string | null;
  apiVersion: string;
  customHeaders: Record<string, string> | null;
  createdAt: Date;
  updatedAt: Date;
};

export function toWebhook(row: EndpointRow): Webhook {
  return {
    id: row.id,
    targetUrl: row.targetUrl,
    description: row.description,
    operations: row.operations ?? [],
    hasSecret: Boolean(row.hasSecret),
    secretRotatedAt: row.secretRotatedAt,
    consecutiveFailures: row.consecutiveFailures,
    failingSince: row.failingSince,
    disabledAt: row.disabledAt,
    disabledReason: row.disabledReason ?? null,
    apiVersion: row.apiVersion,
    customHeaderNames: headerNames(row.customHeaders),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Stable wire shape for both the dashboard and v1 handlers. */
export function toWebhookJson(webhook: Webhook) {
  return {
    id: webhook.id,
    targetUrl: webhook.targetUrl,
    description: webhook.description,
    operations: webhook.operations,
    hasSecret: webhook.hasSecret,
    secretRotatedAt: webhook.secretRotatedAt?.toISOString() ?? null,
    consecutiveFailures: webhook.consecutiveFailures,
    failingSince: webhook.failingSince?.toISOString() ?? null,
    disabledAt: webhook.disabledAt?.toISOString() ?? null,
    disabledReason: webhook.disabledReason,
    apiVersion: webhook.apiVersion,
    customHeaderNames: webhook.customHeaderNames,
    createdAt: webhook.createdAt.toISOString(),
    updatedAt: webhook.updatedAt.toISOString(),
  };
}

/** Pack still-valid previous secrets (max two kept, own expiry). Mirrors lib/webhooks/signingKeys.ts. */
export function packPreviousSecrets(existing: {
  secret: string | null;
  previousSecret?: string | null | undefined;
}): string | null {
  const now = Date.now();
  const entries: Array<{ s: string; exp: number }> = [];
  const push = (s: string, exp: number) => {
    if (exp > now) entries.push({ s, exp });
  };
  if (existing.previousSecret) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(existing.previousSecret);
    } catch {
      parsed = null;
    }
    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        if (
          entry !== null &&
          typeof entry === "object" &&
          typeof (entry as { s?: unknown }).s === "string" &&
          typeof (entry as { exp?: unknown }).exp === "number"
        ) {
          push((entry as { s: string }).s, (entry as { exp: number }).exp);
        }
        // Malformed entries: dropped, never carried forward.
      }
    }
  }
  if (existing.secret) push(existing.secret, now + WEBHOOK_SECRET_OVERLAP_MS);
  const capped = entries.slice(-2);
  return capped.length > 0 ? JSON.stringify(capped) : null;
}

export function assertOrgScope(actor: ApiActor) {
  assertOrgScoped(actor);
}

export function assertWebhookManager(actor: ApiActor) {
  if (!isAdmin(actor.role)) {
    throw new ApiError({
      code: "forbidden",
      message: "You do not have permission to manage webhooks",
    });
  }
}

export function cleanSecret(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  if (!isValidWebhookSecret(trimmed)) {
    throw new ApiError({
      code: "bad_request",
      message:
        "Secret must be `whsec_` followed by 24-64 base64-encoded bytes. Leave it blank to generate one.",
    });
  }
  return trimmed;
}

export async function orgContext(organizationId: string) {
  const organization = await db.query.Organization.findFirst({
    columns: { metadata: true, slug: true, name: true },
    where: { id: organizationId },
  });
  return {
    region: triggerRegionFromOrg(organization?.metadata ?? null),
    slug: organization?.slug ?? null,
    name: organization?.name ?? null,
  };
}

export function normalizeOperationsOrThrow(operations: string[]): string[] {
  try {
    return normalizeWebhookPatterns(operations);
  } catch (e) {
    throw new ApiError({
      code: "unprocessable_entity",
      message:
        e instanceof Error ? e.message : "Invalid webhook event patterns",
    });
  }
}

export function headersOrThrow(
  normalize: () => Record<string, string> | null,
): Record<string, string> | null {
  try {
    return normalize();
  } catch (e) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: e instanceof Error ? e.message : "Invalid custom headers",
    });
  }
}
