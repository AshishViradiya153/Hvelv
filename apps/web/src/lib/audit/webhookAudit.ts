import "server-only";

import { waitUntil } from "@vercel/functions";

import {
  WEBHOOK_ACTION,
  type WebhookAction,
} from "@/features/analytics/shared/audit/auditLogTypes.ts";
import type { ApiActor } from "@/features/auth/server";
import { resolveAuditUser, userActor } from "@/lib/audit/auditActor";
import { emitAudit } from "@/lib/audit/emitAudit";
import type { RecordAuditLogOptions } from "@/lib/tinybird/recordAuditLog";

type WebhookAuditDetails = {
  webhookId?: string | undefined;
  outboxId?: string | undefined;
  targetHost: string | null;
  deliveryId?: string | undefined;
  count?: number | undefined;
};

async function buildRow(
  organizationId: string,
  actor: ApiActor,
  action: WebhookAction,
  details: WebhookAuditDetails,
): Promise<RecordAuditLogOptions> {
  const user = await resolveAuditUser(actor.userId);
  const metadata: Record<string, string> = {};
  if (details.targetHost) metadata["targetHost"] = details.targetHost;
  if (details.deliveryId) metadata["deliveryId"] = details.deliveryId;
  if (details.outboxId) metadata["outboxId"] = details.outboxId;
  if (details.count !== undefined) metadata["count"] = String(details.count);
  return {
    organizationId,
    action,
    actor: userActor(user),
    ...(details.webhookId
      ? { targets: [{ type: "webhook", id: details.webhookId }] }
      : {}),
    ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
  };
}

function hostOf(targetUrl: string | null | undefined): string | null {
  if (!targetUrl) return null;
  try {
    return new URL(targetUrl).host;
  } catch {
    return null;
  }
}

function emit(row: Promise<RecordAuditLogOptions>): Promise<void> {
  const write = row
    .then((built) => emitAudit(built, "Webhooks"))
    .catch((error: unknown) => {
      console.error("Webhook audit emit failed", error);
    });
  waitUntil(write);
  return write;
}

export function auditWebhookCreated(args: {
  organizationId: string;
  actor: ApiActor;
  webhookId: string;
  targetUrl: string | null;
}): Promise<void> {
  return emit(
    buildRow(args.organizationId, args.actor, WEBHOOK_ACTION.created, {
      webhookId: args.webhookId,
      targetHost: hostOf(args.targetUrl),
    }),
  );
}

export function auditWebhookUpdated(args: {
  organizationId: string;
  actor: ApiActor;
  webhookId: string;
  targetUrl: string | null;
}): Promise<void> {
  return emit(
    buildRow(args.organizationId, args.actor, WEBHOOK_ACTION.updated, {
      webhookId: args.webhookId,
      targetHost: hostOf(args.targetUrl),
    }),
  );
}

export function auditWebhookSecretRotated(args: {
  organizationId: string;
  actor: ApiActor;
  webhookId: string;
  targetUrl: string | null;
}): Promise<void> {
  return emit(
    buildRow(args.organizationId, args.actor, WEBHOOK_ACTION.secretRotated, {
      webhookId: args.webhookId,
      targetHost: hostOf(args.targetUrl),
    }),
  );
}

export function auditWebhookDeleted(args: {
  organizationId: string;
  actor: ApiActor;
  webhookId: string;
  targetUrl: string | null;
}): Promise<void> {
  return emit(
    buildRow(args.organizationId, args.actor, WEBHOOK_ACTION.deleted, {
      webhookId: args.webhookId,
      targetHost: hostOf(args.targetUrl),
    }),
  );
}

export function auditWebhookTestSent(args: {
  organizationId: string;
  actor: ApiActor;
  webhookId: string;
  targetUrl: string | null;
}): Promise<void> {
  return emit(
    buildRow(args.organizationId, args.actor, WEBHOOK_ACTION.testSent, {
      webhookId: args.webhookId,
      targetHost: hostOf(args.targetUrl),
    }),
  );
}

export function auditWebhookDeliveryRetried(args: {
  organizationId: string;
  actor: ApiActor;
  webhookId: string;
  deliveryId: string;
}): Promise<void> {
  return emit(
    buildRow(args.organizationId, args.actor, WEBHOOK_ACTION.deliveryRetried, {
      webhookId: args.webhookId,
      targetHost: null,
      deliveryId: args.deliveryId,
    }),
  );
}

export function auditWebhookDeliveryReplayed(args: {
  organizationId: string;
  actor: ApiActor;
  webhookId: string;
  count: number;
}): Promise<void> {
  return emit(
    buildRow(args.organizationId, args.actor, WEBHOOK_ACTION.deliveryReplayed, {
      webhookId: args.webhookId,
      targetHost: null,
      count: args.count,
    }),
  );
}

export function auditWebhookDeadLetterRequeued(args: {
  organizationId: string;
  actor: ApiActor;
  outboxId: string;
}): Promise<void> {
  return emit(
    buildRow(
      args.organizationId,
      args.actor,
      WEBHOOK_ACTION.deadLetterRequeued,
      { outboxId: args.outboxId, targetHost: null },
    ),
  );
}

export function auditWebhookDeliveriesCleared(args: {
  organizationId: string;
  actor: ApiActor;
  webhookId: string;
  count: number;
}): Promise<void> {
  return emit(
    buildRow(
      args.organizationId,
      args.actor,
      WEBHOOK_ACTION.deliveriesCleared,
      { webhookId: args.webhookId, targetHost: null, count: args.count },
    ),
  );
}
