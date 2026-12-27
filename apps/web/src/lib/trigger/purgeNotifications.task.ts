import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

import { db, sql } from "@hvelv/db";

import {
  trimNotifications,
  type NotificationOwnerKey,
  type NotificationTrimBoundary,
} from "@/lib/trigger/utils/notificationTrim";
import { withinSweepBudget } from "@/lib/trigger/utils/sweepDeadline";

const CRON_MAX_DURATION_SEC = 5 * 60;
const BATCH_SIZE = 1000;
/** At most this many open rows per (org, user). */
const OPEN_CAP = 2000;

// Cron expressions run in UTC (Trigger.dev default).
export const purgeNotifications = schedules.task({
  id: "purge-notifications",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "0 4 * * *",
  run: async () => {
    const startedAt = Date.now();
    const withinBudget = () =>
      withinSweepBudget(startedAt, CRON_MAX_DURATION_SEC);

    let expired = 0;
    for (;;) {
      if (!withinBudget()) break;
      const removed = await db.execute<{ id: string }>(sql`
        DELETE FROM "Notification"
        WHERE id IN (
          SELECT id FROM "Notification"
          WHERE "expiresAt" IS NOT NULL AND "expiresAt" < NOW()
          ORDER BY "expiresAt" ASC
          LIMIT ${BATCH_SIZE}
        )
        RETURNING id
      `);
      expired += removed.rows.length;
      if (removed.rows.length < BATCH_SIZE) break;
    }

    // Seek each over-cap owner's boundary on the (org, user, createdAt DESC)
    // index, then delete below it in batches - never re-rank the whole inbox.
    const trimmed = await trimNotifications(
      {
        listOverCapOwners: async (): Promise<NotificationOwnerKey[]> => {
          const { rows } = await db.execute<NotificationOwnerKey>(sql`
            SELECT "organizationId", "userId" FROM "Notification"
            GROUP BY "organizationId", "userId"
            HAVING COUNT(*) > ${OPEN_CAP}
          `);
          return rows;
        },
        findCapBoundary: async (
          owner: NotificationOwnerKey,
        ): Promise<NotificationTrimBoundary | null> => {
          const { rows } = await db.execute<NotificationTrimBoundary>(sql`
            SELECT "createdAt", id FROM "Notification"
            WHERE "organizationId" = ${owner.organizationId}
              AND "userId" = ${owner.userId}
            ORDER BY "createdAt" DESC, id DESC
            OFFSET ${OPEN_CAP - 1} LIMIT 1
          `);
          return rows[0] ?? null;
        },
        deleteOlderThan: async (
          owner: NotificationOwnerKey,
          boundary: NotificationTrimBoundary,
          limit: number,
        ): Promise<number> => {
          const { rows } = await db.execute<{ id: string }>(sql`
            DELETE FROM "Notification" WHERE id IN (
              SELECT id FROM "Notification"
              WHERE "organizationId" = ${owner.organizationId}
                AND "userId" = ${owner.userId}
                AND ("createdAt", id) < (${boundary.createdAt}::timestamptz, ${boundary.id}::uuid)
              ORDER BY "createdAt" ASC, id ASC
              LIMIT ${limit}
            )
            RETURNING id
          `);
          return rows.length;
        },
        withinBudget,
      },
      { batchSize: BATCH_SIZE },
    );

    logger.info("[purge-notifications] Completed", { expired, trimmed });
    return { expired, trimmed };
  },
});
