import "server-only";

import { desc, eq, gt, inArray, isNull, sql, type DbOrTx } from "@hvelv/db";
import type { NotificationCategory, NotificationKind } from "@hvelv/db/enums";
import { Notification } from "@hvelv/db/schema";

import {
  capUnread,
  clampPageSize,
  UNREAD_MAX,
} from "@/features/notifications/limits";
import type { NotificationCursor } from "@/features/notifications/schemas/values";
import {
  resolveReaderScope,
  roomExclusionPredicate,
} from "@/features/notifications/server/queries/roomVisibility";
import { keysetCondition } from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import {
  buildCursorScope,
  signCursorParts,
  verifyCursorParts,
} from "@/lib/api/scopedCursor";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

/** Exactly the rendered fields; stored title and refs never travel. */
interface FeedRow {
  id: string;
  kind: NotificationKind;
  body: string | null;
  deepLink: string | null;
  subscriptionKey: string | null;
  count: number;
  readAt: Date | null;
  createdAt: Date;
}

interface Cursor {
  at: Date;
  id: string;
}

/** Callers validate via the query schema; this only narrows the type. */
function notificationCursorScope(params: {
  organizationId: string;
  userId: string;
  categories?: NotificationCategory[] | null | undefined;
  unreadOnly?: boolean | undefined;
  allScope: boolean;
}): string {
  return buildCursorScope("notifications", {
    organizationId: params.organizationId,
    userId: params.userId,
    categories: params.categories?.length
      ? [...params.categories].sort()
      : null,
    unreadOnly: params.unreadOnly ?? false,
    allScope: params.allScope,
  });
}

/** Signed (scope, position); tampered cursor is a 400, never a skip. */
function toCursor(input: NotificationCursor, scope: string): Cursor {
  if (!verifyCursorParts(scope, input.createdAt, input.id, input.sig)) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  return { at: new Date(input.createdAt), id: input.id };
}

export interface NotificationsOptions {
  organizationId: string;
  userId: string;
  cursor?: NotificationCursor | null | undefined;
  /** Replay rows newer than this instant (offline reconnect catch-up). */
  since?: Date | undefined;
  limit?: number | undefined;
  categories?: NotificationCategory[] | null | undefined;
  unreadOnly?: boolean | undefined;
  /** API-key callers pass the gateway-intersected scope; sessions omit (live resolve). */
  allScopeOverride?: boolean | undefined;
}

export interface NotificationFeedPage {
  rows: FeedRow[];
  nextCursor: NotificationCursor | null;
}

/** Column list matches FeedRow; the projection keeps the payload honest. */
const ROW_COLUMNS = {
  id: Notification.id,
  kind: Notification.kind,
  body: Notification.body,
  deepLink: Notification.deepLink,
  subscriptionKey: Notification.subscriptionKey,
  count: Notification.count,
  readAt: Notification.readAt,
  createdAt: Notification.createdAt,
} as const;

export async function listNotifications(
  tx: DbOrTx,
  params: NotificationsOptions,
): Promise<NotificationFeedPage> {
  const limit = clampPageSize(params.limit);
  const readerScope =
    params.allScopeOverride !== undefined
      ? {
          allScope: params.allScopeOverride ?? false,
        }
      : await resolveReaderScope(tx, params.organizationId, params.userId);
  const cursorScope = notificationCursorScope({
    organizationId: params.organizationId,
    userId: params.userId,
    categories: params.categories,
    unreadOnly: params.unreadOnly,
    allScope: readerScope.allScope,
  });
  const cursor = params.cursor ? toCursor(params.cursor, cursorScope) : null;
  const scope = [
    eq(Notification.organizationId, params.organizationId),
    eq(Notification.userId, params.userId),
    orAll(
      isNull(Notification.expiresAt),
      gt(Notification.expiresAt, new Date()),
    ),
  ];
  // Never surface excluded-room rows (ALL exempt).
  if (!readerScope.allScope) {
    scope.push(roomExclusionPredicate(params.userId));
  }
  if (params.categories && params.categories.length > 0) {
    scope.push(inArray(Notification.category, params.categories));
  }
  if (params.unreadOnly) scope.push(isNull(Notification.readAt));
  if (params.since) {
    // Replay ignores the page cursor; client merges by id.
    scope.push(gt(Notification.createdAt, params.since));
  } else if (cursor) {
    scope.push(
      keysetCondition(Notification.createdAt, Notification.id, cursor, "desc"),
    );
  }

  const rows = await tx
    .select(ROW_COLUMNS)
    .from(Notification)
    .where(andAll(...scope))
    .orderBy(desc(Notification.createdAt), desc(Notification.id))
    .limit(limit + 1);

  const page = rows.slice(0, limit);
  const probe = rows.length > limit;
  const last = page.length > 0 ? page[page.length - 1] : undefined;
  return {
    rows: page,
    nextCursor:
      probe && last
        ? {
            createdAt: last.createdAt.toISOString(),
            id: last.id,
            sig: signCursorParts(
              cursorScope,
              last.createdAt.toISOString(),
              last.id,
            ),
          }
        : null,
  };
}

/** Unread-and-unseen count for the badge dot; distinct from `countUnread`. */
export async function countUnseen(
  tx: DbOrTx,
  organizationId: string,
  userId: string,
  allScopeOverride?: boolean | undefined,
): Promise<number> {
  const scope = [
    eq(Notification.organizationId, organizationId),
    eq(Notification.userId, userId),
    isNull(Notification.readAt),
    isNull(Notification.seenAt),
    orAll(
      isNull(Notification.expiresAt),
      gt(Notification.expiresAt, new Date()),
    ),
  ];
  const readerScope =
    allScopeOverride !== undefined
      ? {
          allScope: allScopeOverride,
        }
      : await resolveReaderScope(tx, organizationId, userId);
  if (!readerScope.allScope) scope.push(roomExclusionPredicate(userId));
  const capped = await tx
    .select({ one: sql`1` })
    .from(Notification)
    .where(andAll(...scope))
    .limit(UNREAD_MAX + 1);
  return capUnread(capped.length);
}

export async function countUnread(
  tx: DbOrTx,
  organizationId: string,
  userId: string,
  allScopeOverride?: boolean | undefined,
): Promise<number> {
  // Probe only up to the cap; the badge never exposes an exact total above it.
  const scope = [
    eq(Notification.organizationId, organizationId),
    eq(Notification.userId, userId),
    isNull(Notification.readAt),
    orAll(
      isNull(Notification.expiresAt),
      gt(Notification.expiresAt, new Date()),
    ),
  ];
  const readerScope =
    allScopeOverride !== undefined
      ? {
          allScope: allScopeOverride,
        }
      : await resolveReaderScope(tx, organizationId, userId);
  if (!readerScope.allScope) {
    scope.push(roomExclusionPredicate(userId));
  }
  const capped = await tx
    .select({ one: sql`1` })
    .from(Notification)
    .where(andAll(...scope))
    .limit(UNREAD_MAX + 1);
  return capUnread(capped.length);
}
