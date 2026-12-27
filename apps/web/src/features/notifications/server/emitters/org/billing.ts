import "server-only";

import { db } from "@hvelv/db";
import { dayKey } from "@hvelv/shared/lib/format";

import type { MailEvent } from "@/features/billing/server";
import { ref } from "@/features/notifications/server/emitters/text";
import { notifyUsers } from "@/features/notifications/server/notify";
import { resolveAdminIds } from "@/features/notifications/server/resolve";
import { encodeBody } from "@/features/notifications/shared/bodies";
import { getOrganizationIdentity } from "@/lib/api/organizationLookup";

async function orgBillingTarget(organizationId: string) {
  const org = await getOrganizationIdentity(organizationId);
  if (!org) return null;
  const recipients = await resolveAdminIds(db, organizationId);
  if (recipients.length === 0) return null;
  return {
    deepLink: `/organization/${org.slug}/settings/billing`,
    orgName: org.name,
    recipients,
  };
}

export async function notifyTrialEnding(
  organizationId: string,
  endsAt: Date,
): Promise<void> {
  const target = await orgBillingTarget(organizationId);
  if (!target) return;

  const days = Math.max(
    1,
    Math.ceil((endsAt.getTime() - Date.now()) / 86_400_000),
  );
  await notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind: "TRIAL_ENDING",
    userIds: target.recipients,
    body: encodeBody("trialEnding", { days }),
    deepLink: target.deepLink,
    dedupeKey: `trial:ending:${organizationId}:${endsAt.toISOString()}:${days}`,
  });
}

export async function notifyTrialEnded(organizationId: string): Promise<void> {
  const target = await orgBillingTarget(organizationId);
  if (!target) return;

  await notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind: "TRIAL_ENDED",
    userIds: target.recipients,
    body: encodeBody("trialEnded", {}),
    deepLink: target.deepLink,
    dedupeKey: `trial:ended:${organizationId}:${dayKey()}`,
  });
}

const SUBSCRIPTION_BODY = {
  activated: "activated",
  planChanged: "planChanged",
  cancelScheduled: "cancelScheduled",
  ended: "ended",
  paymentRecovered: "paymentRecovered",
} as const;

export async function notifySubscriptionChanged(
  organizationId: string,
  event: MailEvent,
  /** Idempotency anchor; synthesized from the transition when omitted so
   * a NULL dedupe never silently duplicates on emit retries. */
  dedupeKey?: string,
): Promise<void> {
  const target = await orgBillingTarget(organizationId);
  if (!target) return;

  await notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind: "SUBSCRIPTION_CHANGED",
    userIds: target.recipients,
    body: encodeBody(SUBSCRIPTION_BODY[event], {}),
    deepLink: target.deepLink,
    dedupeKey:
      dedupeKey ??
      `subscription:changed:${organizationId}:${event}:${dayKey()}`,
  });
}

/** Persisted deny is the backstop when Stripe cannot confirm an ended trial's
 * card. It is an operational AUDIT_EVENT, so recipients can opt out. */
export async function notifyTrialAccessDenied(
  organizationId: string,
  syncFailures: number,
  deniedAt: Date,
): Promise<void> {
  const target = await orgBillingTarget(organizationId);
  if (!target) return;

  await notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind: "AUDIT_EVENT",
    userIds: target.recipients,
    body: encodeBody("accessDenied", { attempts: syncFailures }),
    deepLink: target.deepLink,
    dedupeKey: `trial:local-deny:${organizationId}:${deniedAt.toISOString()}`,
  });
}

/** Renags daily while full; one row per day. */
export async function notifySeatLimit(
  organizationId: string,
  input: { seats: number; used: number },
): Promise<void> {
  const target = await orgBillingTarget(organizationId);
  if (!target) return;

  const day = dayKey();
  await notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind: "SEAT_LIMIT",
    userIds: target.recipients,
    body: encodeBody("seatLimit", { used: input.used, seats: input.seats }),
    deepLink: target.deepLink,
    dedupeKey: `seat:limit:${organizationId}:${day}`,
  });
}

/** Daily nag while a metered document pool is full (library or one dataroom). */
export async function notifyDocumentStorageLimit(
  organizationId: string,
  input: { used: number; limit: number; dataRoomId: string | null },
): Promise<void> {
  const target = await orgBillingTarget(organizationId);
  if (!target) return;

  const room = input.dataRoomId
    ? await db.query.dataRoom.findFirst({
        columns: { name: true },
        where: { id: input.dataRoomId, organizationId },
      })
    : null;
  const pool = input.dataRoomId
    ? ref(room?.name ?? "this dataroom", "room", input.dataRoomId)
    : "__library__";

  await notifyUsers(db, {
    organizationId,
    dataRoomId: input.dataRoomId,
    kind: "DOCUMENT_STORAGE_LIMIT",
    userIds: target.recipients,
    body: encodeBody("documentStorageLimit", {
      used: input.used,
      limit: input.limit,
      pool,
    }),
    deepLink: target.deepLink,
    dedupeKey: `document:limit:${organizationId}:${input.dataRoomId ?? "library"}:${dayKey()}`,
  });
}

/** One alert per failed Stripe invoice; retrying the same invoice is deduped. */
export async function notifyPaymentFailed(
  organizationId: string,
  invoiceId: string,
): Promise<void> {
  const target = await orgBillingTarget(organizationId);
  if (!target) return;

  await notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind: "PAYMENT_FAILED",
    userIds: target.recipients,
    body: encodeBody("paymentFailed", {}),
    deepLink: target.deepLink,
    dedupeKey: `payment:failed:${organizationId}:${invoiceId}`,
  });
}
