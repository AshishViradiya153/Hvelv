import { sendOnboardingNudges } from "@/features/notifications/server/emitters/org/onboarding";

import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

const CRON_MAX_DURATION_SEC = 5 * 60;

// Cron expressions run in UTC (Trigger.dev default).
export const onboardingNudgeSweep = schedules.task({
  id: "onboarding-nudge-sweep",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "0 10 * * *",
  run: async () => {
    const result = await sendOnboardingNudges();
    logger.info("[onboarding-nudge-sweep] Completed", result);
    return result;
  },
});
