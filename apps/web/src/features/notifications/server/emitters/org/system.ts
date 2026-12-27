import "server-only";

import { createHash } from "node:crypto";

import { db } from "@hvelv/db";
import { dayKey } from "@hvelv/shared/lib/format";

import { plain } from "@/features/notifications/server/emitters/text";
import { notifyUsers } from "@/features/notifications/server/notify";
import { resolveAdminIds } from "@/features/notifications/server/resolve";
import { encodeBody } from "@/features/notifications/shared/bodies";
import { resolveOrgSlug } from "@/lib/emails/notifyRecipients";
import { devWhEditUrl } from "@/lib/utils/routes/settingsRoutes";

/** Stable per-job key: also the delivery marker for a terminal export notice. */
export function bulkNoticeDedupeKey(
  kind: "ready" | "failed",
  jobId: string,
): string {
  return `bulk:${kind}:${jobId}`;
}

/** True once the in-app notice row exists (notifyUsers dedupes on its key),
 *  so a retry can re-attempt delivery without depending on the email markers. */
export async function bulkNoticeDelivered(args: {
  organizationId: string;
  userId: string;
  jobId: string;
  ready: boolean;
}): Promise<boolean> {
  const row = await db.query.Notification.findFirst({
    columns: { id: true },
    where: {
      organizationId: args.organizationId,
      userId: args.userId,
      dedupeKey: bulkNoticeDedupeKey(
        args.ready ? "ready" : "failed",
        args.jobId,
      ),
    },
  });
  return Boolean(row);
}

async function notifyBulkResult(
  kind: "BULK_READY" | "BULK_FAILED",
  organizationId: string,
  userId: string,
  jobId: string,
  exportTitle: string,
): Promise<void> {
  const slug = await resolveOrgSlug(db, organizationId);
  await notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind,
    userIds: [userId],
    body: encodeBody(
      kind === "BULK_READY" ? "bulkExportReady" : "bulkExportFailed",
      {
        title: plain(exportTitle),
      },
    ),
    deepLink: `/organization/${slug}/downloads?job=${encodeURIComponent(jobId)}`,
    dedupeKey: bulkNoticeDedupeKey(
      kind === "BULK_READY" ? "ready" : "failed",
      jobId,
    ),
  });
}

export function notifyBulkReady(
  organizationId: string,
  userId: string,
  jobId: string,
  exportTitle: string,
): Promise<void> {
  return notifyBulkResult(
    "BULK_READY",
    organizationId,
    userId,
    jobId,
    exportTitle,
  );
}

export function notifyBulkFailed(
  organizationId: string,
  userId: string,
  jobId: string,
  exportTitle: string,
): Promise<void> {
  return notifyBulkResult(
    "BULK_FAILED",
    organizationId,
    userId,
    jobId,
    exportTitle,
  );
}

export async function notifyWebhookDisabled(
  organizationId: string,
  webhookId: string,
): Promise<void> {
  const endpoint = await db.query.WebhookEndpoint.findFirst({
    columns: { targetUrl: true, disabledAt: true },
    where: { id: webhookId, organizationId },
  });
  if (!endpoint?.disabledAt) return;

  const recipients = await resolveAdminIds(db, organizationId);
  if (recipients.length === 0) return;

  await notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind: "WEBHOOK_DISABLED",
    userIds: recipients,
    body: endpoint.targetUrl
      ? encodeBody("webhookDisabledBody", { name: plain(endpoint.targetUrl) })
      : undefined,
    deepLink: devWhEditUrl(await resolveOrgSlug(db, organizationId), webhookId),
    dedupeKey: `webhook:disabled:${webhookId}:${endpoint.disabledAt.getTime()}`,
  });
}

/** Opt-outable operational alert: missing preference row defaults to ON, but
 * recipients who muted AUDIT_EVENT are filtered centrally. */
export async function notifyDocumentRestored(opts: {
  organizationId: string;
  documentId: string;
  documentName: string;
  fromVersionNumber: number;
  toVersionNumber: number;
  operationId: string | null;
  actorUserId: string;
}): Promise<void> {
  const admins = await resolveAdminIds(db, opts.organizationId);
  if (admins.length === 0) return;

  const userIds = admins;

  // Org-wide audit row (like WEBHOOK_DISABLED above): scoping to the
  // placements of the same document.
  const name = plain(opts.documentName);
  await notifyUsers(db, {
    organizationId: opts.organizationId,
    dataRoomId: null,
    kind: "AUDIT_EVENT",
    userIds,
    actorUserId: opts.actorUserId,
    body: encodeBody("documentRestoredVersion", {
      name,
      from: opts.fromVersionNumber,
      to: opts.toVersionNumber,
    }),
    deepLink: `/organization/${await resolveOrgSlug(db, opts.organizationId)}/${opts.documentId}`,
    // Null operationIds must not collide every restore into one key.
    dedupeKey: `restore:${opts.organizationId}:${opts.operationId ?? `${opts.documentId}:${opts.toVersionNumber}:${opts.actorUserId}`}`,
  });
}

export async function notifyDeadLettered(
  organizationId: string,
  count: number,
  events: string[] = [],
): Promise<void> {
  const recipients = await resolveAdminIds(db, organizationId);
  if (recipients.length === 0) return;

  const slug = await resolveOrgSlug(db, organizationId);
  const day = dayKey();
  await notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind: "WEBHOOK_FAILURE",
    userIds: recipients,
    body:
      events.length > 0
        ? encodeBody("deadLetteredEvents", {
            count,
            events: plain(events.slice(0, 3).join(", ")),
          })
        : encodeBody("deadLettered", { count }),
    deepLink: `/organization/${slug}/settings/developers/webhooks`,
    dedupeKey: `webhook:outbox-dlq:${organizationId}:${day}:${count}:${[...events].sort().slice(0, 20).join(",")}`,
  });
}

export async function notifyDomainInvalid(
  organizationId: string,
  domain: string,
  invalidDays: number,
): Promise<number> {
  const recipients = await resolveAdminIds(db, organizationId);
  if (recipients.length === 0) return 0;

  const stage =
    invalidDays >= 30 ? "deleted" : invalidDays >= 28 ? "second" : "first";
  // Epoch by the domain row's last transition so a re-verified domain
  // going invalid again re-notifies at the same stage.
  const domainRow = await db.query.Domain.findFirst({
    columns: { updatedAt: true },
    where: { slug: domain, organizationId },
  });
  const epoch = domainRow
    ? String(new Date(domainRow.updatedAt).getTime())
    : dayKey();
  return notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind: "DOMAIN_INVALID",
    userIds: recipients,
    body:
      stage === "deleted"
        ? encodeBody("domainRemoved", { domain: plain(domain) })
        : encodeBody("domainInvalid", {
            domain: plain(domain),
            days: invalidDays,
          }),
    deepLink: `/organization/${await resolveOrgSlug(db, organizationId)}/settings/domain`,
    dedupeKey: `domain:invalid:${createHash("sha256").update(domain).digest("hex").slice(0, 16)}:${stage}:${epoch}`,
  });
}

export async function notifyDomainVerified(
  organizationId: string,
  domain: string,
): Promise<number> {
  const recipients = await resolveAdminIds(db, organizationId);
  if (recipients.length === 0) return 0;

  // Epoch by the domain row's last transition so re-verification re-notifies.
  const domainRow = await db.query.Domain.findFirst({
    columns: { updatedAt: true },
    where: { slug: domain, organizationId },
  });
  const epoch = domainRow
    ? String(new Date(domainRow.updatedAt).getTime())
    : dayKey();
  return notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind: "DOMAIN_VERIFIED",
    userIds: recipients,
    body: encodeBody("domainVerified", { domain: plain(domain) }),
    deepLink: `/organization/${await resolveOrgSlug(db, organizationId)}/settings/domain`,
    dedupeKey: `domain:verified:${createHash("sha256").update(domain).digest("hex").slice(0, 16)}:${epoch}`,
  });
}

export async function notifyDocumentProcessingFailed(opts: {
  organizationId: string;
  documentId: string;
  documentName: string;
  versionId: string;
  attempt: number;
}): Promise<number> {
  const recipients = await resolveAdminIds(db, opts.organizationId);
  if (recipients.length === 0) return 0;

  return notifyUsers(db, {
    organizationId: opts.organizationId,
    dataRoomId: null,
    kind: "DOCUMENT_PROCESSING_FAILED",
    userIds: recipients,
    body: encodeBody("documentProcessingFailed", {
      document: plain(opts.documentName),
    }),
    deepLink: `/organization/${await resolveOrgSlug(db, opts.organizationId)}/${opts.documentId}`,
    dedupeKey: `document:processing-failed:${opts.versionId}:${opts.attempt}`,
  });
}
