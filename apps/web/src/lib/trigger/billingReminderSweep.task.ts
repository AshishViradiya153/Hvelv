/* @license Enterprise */

import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

import { sendBillingReminders } from "@/features/billing/server/subscriptions/reminders";

const CRON_MAX_DURATION_SEC = 5 * 60;

// Hourly (UTC); per-org 08:00 local gate + DB claim dedupes sends.
export const billingReminderSweep = schedules.task({
  id: "billing-reminders",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "0 * * * *",
  run: async () => {
    const result = await sendBillingReminders();
    logger.info("[billing-reminders] Completed", result);
    return result;
  },
});
