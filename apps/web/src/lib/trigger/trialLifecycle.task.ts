/* @license Enterprise */

import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

const CRON_MAX_DURATION_SEC = 15 * 60;

/** Order matters: warning mails must land before the retention purge. */
// Cron expressions run in UTC (Trigger.dev default).
export const trialLifecycle = schedules.task({
  id: "trial-lifecycle",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "0 */6 * * *",
  run: async () => {
    const {
      expireOverdueTrials,
      purgeExpiredRetentions,
      sendRetentionWarnings,
    } = await import("@/features/billing/server/subscriptions/trial/lifecycle");

    const now = new Date();
    logger.info("[trial-lifecycle] Starting", { at: now.toISOString() });

    const expired = await expireOverdueTrials(now);
    logger.info("[trial-lifecycle] Overdue trial expiry", expired);

    const retentionWarnings = await sendRetentionWarnings(now);
    logger.info("[trial-lifecycle] Retention warnings", retentionWarnings);

    const purged = await purgeExpiredRetentions(now);
    logger.info("[trial-lifecycle] Retention purge", purged);

    return { expired, retentionWarnings, purged };
  },
});
