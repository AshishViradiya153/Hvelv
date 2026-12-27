import "server-only";

import { waitUntil } from "@vercel/functions";

import { afterCommit, and, eq, sql, type DbOrTx } from "@hvelv/db";
import type { NotificationKind } from "@hvelv/db/enums";
import { dataRoom, Notification } from "@hvelv/db/schema";

import { hasGenericEmailChannel } from "@/features/notifications/emailKinds";
import {
  emailRecipientIdsFor,
  filterRecipients,
} from "@/features/notifications/server/resolve";
import { expiryFor, metaFor } from "@/features/notifications/shared/kinds.ts";

export interface NotifyInput {
  organizationId: string;
  dataRoomId: string | null;
  kind: NotificationKind;
  userIds: string[];
  body?: string | null | undefined;
  deepLink?: string | null | undefined;
  subscriptionKey?: string | null | undefined;
  dedupeKey?: string | null | undefined;
  actorUserId?: string | null | undefined;
}

export interface NotifyViewInput extends Omit<
  NotifyInput,
  "kind" | "dedupeKey"
> {
  kind: Extract<
    NotificationKind,
    "VIEW_DOCUMENT" | "VIEW_DATAROOM" | "DOWNLOAD"
  >;
  dedupeKey: string;
}

interface BuiltRow {
  organizationId: string;
  userId: string;
  dataRoomId: string | null;
  kind: NotificationKind;
  category: ReturnType<typeof metaFor>["category"];
  body: string | null;

  deepLink: string | null;
  subscriptionKey: string | null;
  dedupeKey: string | null;
  expiresAt: Date;
}

/** Internal paths only: refuse scheme, `//`, backslash, whitespace, controls. */
function safeDeepLink(deepLink: string | null | undefined): string | null {
  return deepLink &&
    deepLink.startsWith("/") &&
    !deepLink.startsWith("//") &&
    !/[\\\s\p{Cc}]/u.test(deepLink)
    ? deepLink
    : null;
}

function buildRows(
  input: NotifyInput,
  recipients: string[],
): { rows: BuiltRow[]; expiresAt: Date } {
  const meta = metaFor(input.kind);
  const expiresAt = expiryFor(input.kind);
  return {
    expiresAt,
    rows: recipients.map((userId) => ({
      organizationId: input.organizationId,
      userId,
      dataRoomId: input.dataRoomId,
      kind: input.kind,
      category: meta.category,
      body: input.body ?? null,

      deepLink: safeDeepLink(input.deepLink),
      subscriptionKey: input.subscriptionKey ?? null,
      dedupeKey: input.dedupeKey ?? null,
      expiresAt,
    })),
  };
}

/** Post-commit generic email; dedicated kinds excluded. */
function queueGenericEmails(input: NotifyInput, userIds: string[]): void {
  if (userIds.length === 0 || !hasGenericEmailChannel(input.kind)) return;
  afterCommit(() => {
    // Keep the post-response email alive: the caller's waitUntil only holds
    // the emit promise, which resolves before this deferred send.
    waitUntil(
      (async () => {
        const { sendKindNotificationEmail } =
          await import("@/lib/emails/sendKindNotificationEmail");
        await sendKindNotificationEmail({
          organizationId: input.organizationId,
          userIds,
          kind: input.kind,
          body: input.body ?? null,
          deepLink: safeDeepLink(input.deepLink),
          dedupeKey: input.dedupeKey ?? null,
        });
      })(),
    );
  });
}

async function prepareRows(tx: DbOrTx, input: NotifyInput) {
  // Fail closed on foreign/missing room; read filters key off room id.
  if (input.dataRoomId) {
    const room = await tx
      .select({ id: dataRoom.id })
      .from(dataRoom)
      .where(
        and(
          eq(dataRoom.id, input.dataRoomId),
          eq(dataRoom.organizationId, input.organizationId),
        ),
      )
      .limit(1);
    if (room.length === 0) return null;
  }

  const audience = await filterRecipients(tx, {
    organizationId: input.organizationId,
    dataRoomId: input.dataRoomId,
    kind: input.kind,
    userIds: input.userIds,
    actorUserId: input.actorUserId,
  });
  // In-app is a subset of email, so an empty email audience means no work.
  if (audience.email.length === 0) return null;
  return { ...buildRows(input, audience.inApp), audience };
}

// One multi-row insert per audience can exceed Postgres's 65535 bind
// parameters on large orgs; 1000 rows keeps each statement far below it.
const INSERT_CHUNK_ROWS = 1000;

export async function notifyUsers(
  tx: DbOrTx,
  input: NotifyInput,
): Promise<number> {
  const prepared = await prepareRows(tx, input);
  if (!prepared) return 0;

  // NULL dedupe keys never conflict, so one insert covers both paths.
  const inserted: { userId: string }[] = [];
  for (let i = 0; i < prepared.rows.length; i += INSERT_CHUNK_ROWS) {
    inserted.push(
      ...(await tx
        .insert(Notification)
        .values(prepared.rows.slice(i, i + INSERT_CHUNK_ROWS))
        .onConflictDoNothing({
          target: [
            Notification.organizationId,
            Notification.userId,
            Notification.dedupeKey,
          ],
        })
        .returning({ userId: Notification.userId })),
    );
  }
  // An in-app opt-out silences the row, not the mail.
  queueGenericEmails(
    input,
    emailRecipientIdsFor(
      inserted.map((row) => row.userId),
      prepared.audience,
    ),
  );
  return inserted.length;
}

export async function notifyView(
  tx: DbOrTx,
  input: NotifyViewInput,
): Promise<number> {
  const prepared = await prepareRows(tx, input);
  if (!prepared || prepared.rows.length === 0) return 0;

  const touched: { userId: string }[] = [];
  for (let i = 0; i < prepared.rows.length; i += INSERT_CHUNK_ROWS) {
    touched.push(
      ...(await tx
        .insert(Notification)
        .values(prepared.rows.slice(i, i + INSERT_CHUNK_ROWS))
        .onConflictDoUpdate({
          target: [
            Notification.organizationId,
            Notification.userId,
            Notification.dedupeKey,
          ],
          set: {
            count: sql`${Notification.count} + 1`,
            readAt: null,
            // New activity must re-badge the bell: unseen is what it counts.
            seenAt: null,
            createdAt: sql`now()`,
            expiresAt: prepared.expiresAt,
            // Adopt latest sanitized kind/body/link (excluded.*), never raw input.
            kind: sql`excluded."kind"`,
            category: sql`excluded."category"`,
            dataRoomId: sql`COALESCE(excluded."dataRoomId", "Notification"."dataRoomId")`,
            body: input.body ?? sql`${Notification.body}`,
            deepLink: sql`COALESCE(excluded."deepLink", "Notification"."deepLink")`,
          },
        })
        .returning({ userId: Notification.userId })),
    );
  }
  if (touched.length > 0) {
    queueGenericEmails(
      input,
      touched.map((row) => row.userId),
    );
  }
  return touched.length;
}
