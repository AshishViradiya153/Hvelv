/* @license Enterprise */

import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { reconcileEntitlements } from "@/features/billing/server/license";
import { reconcileBillingSubscriptions } from "@/features/billing/server/subscriptions/stripe/billing/reconcile";

const CRON_MAX_DURATION_SEC = 10 * 60;

export const billingReconcileSweep = schedules.task({
  id: "billing-reconcile-sweep",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "15 * * * *",
  run: async () => {
    if (!isBillingEnabled()) {
      logger.info("[billing-reconcile-sweep] Billing disabled, skipping");
      return {
        checked: 0,
        synced: 0,
        missing: 0,
        failed: 0,
        entitlements: { checked: 0, synced: 0, failed: 0 },
      };
    }
    const result = await reconcileBillingSubscriptions();
    const entitlements = await reconcileEntitlements();
    logger.info("[billing-reconcile-sweep] Completed", {
      ...result,
      entitlements,
    });
    return { ...result, entitlements };
  },
});
