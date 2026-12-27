import "server-only";

import {
  and,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  sql,
  type DbOrTx,
} from "@hvelv/db";
import type { NotificationCategory } from "@hvelv/db/enums";
import { Notification } from "@hvelv/db/schema";

import { orAll } from "@/lib/db/sqlPredicates";

import {
  readerRoomPredicate,
  resolveReaderScope,
  type ReaderScope,
} from "./roomVisibility";

export interface ReadScope {
  organizationId: string;
  userId: string;
  /** When present, bulk actions affect only these categories. */
  categories?: NotificationCategory[] | null | undefined;
  /** Pre-resolved visibility (API-key callers); resolved from the role when absent. */
  reader?: ReaderScope | undefined;
}

async function roomFilterFor(
  tx: DbOrTx,
  scope: ReadScope,
): Promise<ReturnType<typeof readerRoomPredicate>> {
  const reader =
    scope.reader ??
    (await resolveReaderScope(tx, scope.organizationId, scope.userId));
  return readerRoomPredicate(scope.userId, reader);
}

function categoryFilter(scope: ReadScope) {
  const categories = scope.categories?.filter(Boolean) ?? [];
  return categories.length > 0
    ? sql`AND "category" IN (${sql.join(
        categories.map((category) => sql`${category}`),
        sql`, `,
      )})`
    : sql``;
}

const BATCH_SIZE = 1000;
const MAX_BATCHES = 1_000;

async function batchedWrite(
  write: (limit: number) => Promise<{ rows: { id: string }[] }>,
): Promise<number> {
  let total = 0;
  for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
    const result = await write(BATCH_SIZE);
    total += result.rows.length;
    if (result.rows.length < BATCH_SIZE) return total;
  }
  // Never report partial completion as done.
  throw new Error(
    `notification bulk operation exhausted ${MAX_BATCHES} batches of ${BATCH_SIZE}; refusing to report partial completion`,
  );
}

export async function markRead(
  tx: DbOrTx,
  scope: ReadScope,
  ids: string[],
): Promise<number> {
  if (ids.length === 0) return 0;
  const now = new Date();
  const roomFilter = await roomFilterFor(tx, scope);
  const updated = await tx
    .update(Notification)
    .set({ readAt: now, seenAt: now })
    .where(
      and(
        eq(Notification.organizationId, scope.organizationId),
        eq(Notification.userId, scope.userId),
        inArray(Notification.id, ids),
        isNull(Notification.readAt),
        roomFilter,
      ),
    )
    .returning({ id: Notification.id });
  return updated.length;
}

export async function markThreadRead(
  tx: DbOrTx,
  scope: ReadScope,
  subscriptionKey: string,
): Promise<void> {
  const now = new Date();
  const roomFilter = await roomFilterFor(tx, scope);
  await batchedWrite((limit) =>
    tx.execute<{ id: string }>(sql`
      UPDATE "Notification" SET "readAt" = ${now}, "seenAt" = COALESCE("seenAt", ${now})
      WHERE id IN (
        SELECT id FROM "Notification"
        WHERE "organizationId" = ${scope.organizationId}
          AND "userId" = ${scope.userId}
          AND "subscriptionKey" = ${subscriptionKey}
          AND "readAt" IS NULL
          AND "createdAt" <= ${now}
          AND ${roomFilter}
        LIMIT ${limit}
      )
      RETURNING id
    `),
  );
}

export async function markThreadUnread(
  tx: DbOrTx,
  scope: ReadScope,
  subscriptionKey: string,
): Promise<number> {
  const now = new Date();
  const roomFilter = await roomFilterFor(tx, scope);
  return batchedWrite((limit) =>
    tx.execute<{ id: string }>(sql`
      UPDATE "Notification" SET "readAt" = NULL, "seenAt" = NULL
      WHERE id IN (
        SELECT id FROM "Notification"
        WHERE "organizationId" = ${scope.organizationId}
          AND "userId" = ${scope.userId}
          AND "subscriptionKey" = ${subscriptionKey}
          AND "readAt" IS NOT NULL
          AND ("expiresAt" IS NULL OR "expiresAt" > ${now})
          AND "createdAt" <= ${now}
          AND ${roomFilter}
        LIMIT ${limit}
      )
      RETURNING id
    `),
  );
}

export async function markAllRead(
  tx: DbOrTx,
  scope: ReadScope,
): Promise<number> {
  const now = new Date();
  const roomFilter = await roomFilterFor(tx, scope);
  return batchedWrite((limit) =>
    tx.execute<{ id: string }>(sql`
      UPDATE "Notification" SET "readAt" = ${now}, "seenAt" = COALESCE("seenAt", ${now})
      WHERE id IN (
        SELECT id FROM "Notification"
        WHERE "organizationId" = ${scope.organizationId}
          AND "userId" = ${scope.userId}
          AND "readAt" IS NULL
          AND "createdAt" <= ${now}
          AND ${roomFilter}
          ${categoryFilter(scope)}
        LIMIT ${limit}
      )
      RETURNING id
    `),
  );
}

export async function markUnread(
  tx: DbOrTx,
  scope: ReadScope,
  ids: string[],
): Promise<number> {
  if (ids.length === 0) return 0;
  const roomFilter = await roomFilterFor(tx, scope);
  const updated = await tx
    .update(Notification)
    .set({ readAt: null, seenAt: null })
    .where(
      and(
        eq(Notification.organizationId, scope.organizationId),
        eq(Notification.userId, scope.userId),
        inArray(Notification.id, ids),
        isNotNull(Notification.readAt),
        // Mirror list: NULL-expiry rows are live, so they can go unread.
        orAll(
          isNull(Notification.expiresAt),
          gt(Notification.expiresAt, new Date()),
        ),
        roomFilter,
      ),
    )
    .returning({ id: Notification.id });
  return updated.length;
}

/** Seen (badge cleared) is not read; idempotent and scoped. */
export async function markSeen(
  tx: DbOrTx,
  scope: ReadScope,
  ids: string[],
): Promise<number> {
  if (ids.length === 0) return 0;
  const roomFilter = await roomFilterFor(tx, scope);
  const updated = await tx
    .update(Notification)
    .set({ seenAt: new Date() })
    .where(
      and(
        eq(Notification.organizationId, scope.organizationId),
        eq(Notification.userId, scope.userId),
        inArray(Notification.id, ids),
        isNull(Notification.seenAt),
        roomFilter,
      ),
    )
    .returning({ id: Notification.id });
  return updated.length;
}

/** Bulk seen for the visible feed; snapshot-guarded like markAllRead. */
export async function markAllSeen(
  tx: DbOrTx,
  scope: ReadScope,
): Promise<number> {
  const now = new Date();
  const roomFilter = await roomFilterFor(tx, scope);
  return batchedWrite((limit) =>
    tx.execute<{ id: string }>(sql`
      UPDATE "Notification" SET "seenAt" = ${now}
      WHERE id IN (
        SELECT id FROM "Notification"
        WHERE "organizationId" = ${scope.organizationId}
          AND "userId" = ${scope.userId}
          AND "readAt" IS NULL
          AND "seenAt" IS NULL
          AND "createdAt" <= ${now}
          AND ${roomFilter}
          ${categoryFilter(scope)}
        LIMIT ${limit}
      )
      RETURNING id
    `),
  );
}

export async function deleteNotifications(
  tx: DbOrTx,
  scope: ReadScope,
  ids: string[],
): Promise<number> {
  if (ids.length === 0) return 0;
  const roomFilter = await roomFilterFor(tx, scope);
  const removed = await tx
    .delete(Notification)
    .where(
      and(
        eq(Notification.organizationId, scope.organizationId),
        eq(Notification.userId, scope.userId),
        inArray(Notification.id, ids),
        roomFilter,
      ),
    )
    .returning({ id: Notification.id });
  return removed.length;
}

/** Batched + snapshot-guarded: mid-delete arrivals survive. */
export async function deleteAll(tx: DbOrTx, scope: ReadScope): Promise<number> {
  const now = new Date();
  const roomFilter = await roomFilterFor(tx, scope);
  return batchedWrite((limit) =>
    tx.execute<{ id: string }>(sql`
      DELETE FROM "Notification"
      WHERE id IN (
        SELECT id FROM "Notification"
        WHERE "organizationId" = ${scope.organizationId}
          AND "userId" = ${scope.userId}
          AND "createdAt" <= ${now}
          AND ${roomFilter}
          ${categoryFilter(scope)}
        LIMIT ${limit}
      )
      RETURNING id
    `),
  );
}
