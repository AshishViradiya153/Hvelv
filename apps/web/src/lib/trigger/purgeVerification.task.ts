import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

import { db, sql } from "@hvelv/db";

const CRON_MAX_DURATION_SEC = 2 * 60;
const BATCH_SIZE = 1000;

// Tokens/OTPs would otherwise accumulate; every namespace writes expiresAt.
// Cron runs in UTC (Trigger.dev default).
export const purgeVerification = schedules.task({
  id: "purge-expired-verification",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "15 4 * * *",
  run: async () => {
    const startedAt = Date.now();
    const withinBudget = () =>
      Date.now() - startedAt < (CRON_MAX_DURATION_SEC - 15) * 1000;

    let expired = 0;
    for (;;) {
      if (!withinBudget()) break;
      const removed = await db.execute<{ id: string }>(sql`
        DELETE FROM "Verification"
        WHERE id IN (
          SELECT id FROM "Verification"
          WHERE "expiresAt" < NOW()
          ORDER BY "expiresAt" ASC
          LIMIT ${BATCH_SIZE}
        )
        RETURNING id
      `);
      expired += removed.rows.length;
      if (removed.rows.length < BATCH_SIZE) break;
    }

    logger.info("[purge-expired-verification] Completed", { expired });
    return { expired };
  },
});
