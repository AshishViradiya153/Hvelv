import { reconcileVerificationGrants } from "@/features/analytics/server/verification/reconcile";

import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

import { withinSweepBudget } from "@/lib/trigger/utils/sweepDeadline";

const CRON_MAX_DURATION_SEC = 5 * 60;

/** Rewrites lost grants for proven visits; only owed grants are scanned. */
export const viewerVerifySweep = schedules.task({
  id: "viewer-verify-sweep",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "*/10 * * * *",
  run: async () => {
    const startedAt = Date.now();
    const withinBudget = () =>
      withinSweepBudget(startedAt, CRON_MAX_DURATION_SEC);

    // Bounded by the task budget, not by a fixed batch count: a backlog that
    // outlasts the budget is picked up by the next run.
    const result = await reconcileVerificationGrants({
      maxBatches: 500,
      shouldContinue: withinBudget,
    });

    logger.info("[viewer-verify-sweep] Completed", result);
    return result;
  },
});
